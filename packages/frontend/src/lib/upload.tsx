import {
  ApiError,
  errorMessage,
  fileManifest,
  prepareFiles,
  siteChanges,
  siteChecks,
  uploadFiles,
} from "@redoost/shared";
import type {
  DeploymentUploads,
  Limits,
  ManifestFile,
  SiteCheck,
  SiteFile,
  StoredFile,
  UploadFile,
} from "@redoost/shared";
import type { JSX } from "@solidjs/web";
import {
  createContext,
  createEffect,
  createMemo,
  createStore,
  merge,
  onSettled,
  useContext,
} from "solid-js";

import { api, loadLimits } from "./api";
import { publishToken } from "./auth";
import { clearSession, loadSession, loadToken, saveSession } from "./session";
import type { UploadSession } from "./session";
import { postWithProgress } from "./upload-files";

export type Stage =
  | "idle"
  | "hashing"
  | "creating"
  | "uploading"
  | "completing"
  | "ready"
  | "error";

const sameManifest = (a: ManifestFile[], b: ManifestFile[]) =>
  a.length === b.length &&
  a.every(
    (file, i) =>
      file.path === b[i]?.path &&
      file.size === b[i]?.size &&
      file.sha256 === b[i]?.sha256
  );

const batched = (update: () => void) => {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const flush = () => {
    clearTimeout(timer);
    timer = undefined;
    update();
  };

  const schedule = () => {
    timer ??= setTimeout(flush, 100);
  };

  return { schedule, flush };
};

interface UploadState {
  files: SiteFile[];
  compressed: Record<string, UploadFile>;
  session: UploadSession | null;
  stage: Stage;
  message: string;
  target: string | null;
  slug: string | null;
  expiresAt: string | null;
  password: string;
  lockedUntil: string | null;
  storedFiles: StoredFile[] | null;
  description: string | null;
  note: string;
  checks: SiteCheck[];
  loaded: number;
  uploaded: number;
  uploadCount: number;
  uploadSize: number;
  limits: Limits | null;
}

const useUploadState = () => {
  const initialSession = loadSession();

  const [state, setState] = createStore<UploadState>({
    files: [],
    compressed: {},
    session: initialSession,
    stage: initialSession?.deployment.state === "ready" ? "ready" : "idle",
    message: "",
    target: null,
    slug: null,
    expiresAt: null,
    password: "",
    lockedUntil: null,
    storedFiles: null,
    description: null,
    note: "",
    checks: [],
    loaded: 0,
    uploaded: 0,
    uploadCount: 0,
    uploadSize: 0,
    limits: null,
  });

  const set = <K extends keyof UploadState>(key: K, value: UploadState[K]) =>
    setState((draft) => {
      draft[key] = value;
    });

  let controller: AbortController | null = null;
  let preparation: Promise<UploadFile[]> | null = null;

  const busy = createMemo(() =>
    ["hashing", "creating", "uploading", "completing"].includes(state.stage)
  );

  const live = createMemo(
    () => state.stage === "ready" && state.session !== null
  );

  const totalSize = () =>
    state.files.reduce((sum, { file }) => sum + file.size, 0);

  const compressedFiles = createMemo(() => Object.values(state.compressed));

  const compressedSize = createMemo(() =>
    compressedFiles().length === state.files.length
      ? compressedFiles().reduce((sum, { file }) => sum + file.size, 0)
      : null
  );

  const diff = createMemo(() => {
    const stored = state.storedFiles;

    return stored && siteChanges(state.files, compressedFiles(), stored);
  });

  const unchanged = createMemo(() => {
    const changes = diff();

    return (
      changes !== null &&
      compressedSize() !== null &&
      changes.changes.size === 0 &&
      changes.removed.length === 0
    );
  });

  const percentage = createMemo(() =>
    state.uploadSize ? Math.round((state.loaded / state.uploadSize) * 100) : 0
  );

  createEffect(
    () => state.target,
    (site) => {
      const token = loadToken();

      if (!site || !token) {
        return;
      }

      let current = true;
      api(token)
        .readFiles(site)
        .then((stored) => current && set("storedFiles", stored))
        .catch(() => null);
      api(token)
        .readDeployment(site)
        .then((read) => current && set("description", read.description))
        .catch(() => null);

      return () => {
        current = false;
      };
    }
  );

  onSettled(() => {
    loadLimits()
      .then((read) => set("limits", read))
      .catch(() => null);
  });

  const forgetSite = () => {
    clearSession();
    set("session", null);
    set("target", null);
    set("slug", null);
    set("expiresAt", null);
    set("password", "");
    set("storedFiles", null);
    set("description", null);
    set("note", "");
  };

  const clearFiles = () => {
    preparation = null;
    set("files", []);
    set("compressed", {});
    set("message", "");
    set("lockedUntil", null);
    set("checks", []);
  };

  const showError = (text: string) => {
    clearFiles();
    set("message", text);
  };

  const rejected = (uploads: SiteFile[]) => {
    const results = siteChecks(uploads, state.limits);

    if (results.every(({ passed }) => passed)) {
      return false;
    }

    clearFiles();
    set("checks", results);

    return true;
  };

  const selectFiles = async (selected: SiteFile[]) => {
    if (!selected.length) {
      showError("This folder has no files.");

      return;
    }

    if (live()) {
      forgetSite();
    }

    clearFiles();
    set("stage", "idle");

    // WARNING: check limits before any file is read, so an oversized one can't fill the tab's memory
    if (rejected(selected)) {
      return;
    }

    if (selected.some(({ path }) => path === "index.html")) {
      set("files", selected);
    }

    let batch: Record<string, UploadFile> = {};

    const { schedule, flush } = batched(() => {
      const prepared = batch;
      batch = {};

      if (preparation === run) {
        setState((draft) => {
          Object.assign(draft.compressed, prepared);
        });
      }
    });

    const run = prepareFiles(selected, (file) => {
      batch[file.path] = file;
      schedule();
    });

    preparation = run;

    try {
      await run;
      flush();
    } catch (error) {
      if (preparation !== run) {
        return;
      }

      showError(errorMessage(error));
    }
  };

  const startOver = () => {
    controller?.abort();
    const token = loadToken();
    const current = state.session;

    if (current && current.deployment.state !== "ready" && token) {
      api(token)
        .cancelUpload(current.deployment.slug)
        .catch(() => null);
    }

    forgetSite();
    clearFiles();
    set("stage", "idle");
  };

  const selectUpdate = (site: string, selected: SiteFile[]) => {
    startOver();
    void selectFiles(selected);
    // WARNING: keep this last, since selecting files resets a finished site's target
    set("target", site);
  };

  const chooseTarget = (site: string | null) => {
    set("storedFiles", null);
    set("description", null);
    set("target", site);
    set("message", "");
    set("lockedUntil", null);
  };

  const createSite = async (manifest: ManifestFile[], signal: AbortSignal) => {
    const token = publishToken();

    try {
      return await api(token).createDeployment(
        {
          files: manifest,
          slug: state.slug ?? undefined,
          description: state.description ?? undefined,
          version_description: state.note || undefined,
          expires_at: state.expiresAt ?? undefined,
          password: state.password || undefined,
        },
        signal
      );
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        set("slug", null);
      }

      throw error;
    }
  };

  const prepareUpdate = async (
    site: string,
    manifest: ManifestFile[],
    signal: AbortSignal
  ) => {
    const token = loadToken();

    if (!token) {
      throw new Error("Sign in to update this site.");
    }

    try {
      const deployment = await api(token).updateDeployment(
        site,
        { files: manifest },
        signal
      );

      return { ...deployment, state: "uploading" } satisfies DeploymentUploads;
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        const current = await api(token).readDeployment(site);

        if (Date.parse(current.locked_until) > Date.now()) {
          set("lockedUntil", current.locked_until);
        }
      }

      throw error;
    }
  };

  const takeOver = async () => {
    const token = loadToken();
    const site = state.target;

    if (!site || !token) {
      return;
    }

    try {
      await api(token).cancelUpload(site);
    } catch (error) {
      set("message", errorMessage(error));

      return;
    }

    await publish();
  };

  const cancel = () => {
    controller?.abort();
  };

  const publish = async () => {
    const abort = new AbortController();
    controller = abort;
    set("message", "");
    set("lockedUntil", null);
    set("stage", "hashing");

    try {
      if (!preparation) {
        throw new Error("Select files to publish.");
      }

      const uploads = await preparation;

      if (rejected(uploads)) {
        set("stage", "idle");

        return;
      }

      const manifest = fileManifest(uploads);
      abort.signal.throwIfAborted();

      let active = state.session;

      if (!active) {
        set("stage", "creating");
        const update = state.target;

        const deployment = update
          ? await prepareUpdate(update, manifest, abort.signal)
          : await createSite(manifest, abort.signal);

        active = {
          deployment,
          manifest,
          originalSize: totalSize(),
          description: state.description ?? undefined,
          note: state.note || undefined,
          target: update ?? undefined,
        };
        saveSession(active);
        set("session", active);
      } else if (Date.now() >= Date.parse(active.deployment.locked_until)) {
        throw new Error("The upload window has closed. Start over.");
      } else if (!sameManifest(manifest, active.manifest)) {
        throw new Error("Select the same folder to resume, or start over.");
      }

      const signed = new Set(active.deployment.uploads.map(({ path }) => path));
      const pending = uploads.filter(({ path }) => signed.has(path));
      const progress = new Map<string, number>();
      let done = 0;

      const { schedule, flush } = batched(() => {
        set(
          "loaded",
          [...progress.values()].reduce((sum, bytes) => sum + bytes, 0)
        );
        set("uploaded", done);
      });

      const onProgress = (path: string, bytes: number, complete: boolean) => {
        progress.set(path, bytes);

        if (complete) {
          done += 1;
        }

        schedule();
      };

      set("loaded", 0);
      set("uploaded", 0);
      set("uploadCount", pending.length);
      set(
        "uploadSize",
        pending.reduce((sum, { file }) => sum + file.size, 0)
      );
      set("stage", "uploading");

      try {
        await uploadFiles(active.deployment, pending, {
          concurrency: 32,
          signal: abort.signal,
          onProgress,
          post: postWithProgress,
        });
      } finally {
        flush();
      }

      set("stage", "completing");
      const token = publishToken();

      const result = await api(token).completeDeployment(
        active.deployment.slug,
        {
          files: active.manifest,
          description: active.description,
          version_description: active.note,
        },
        abort.signal
      );

      const finished = {
        ...active,
        deployment: { ...active.deployment, ...result },
      };

      saveSession(finished);
      set("session", finished);
      set("stage", "ready");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        set("message", "Upload cancelled.");
      } else {
        set("message", errorMessage(error));
      }

      set("stage", "error");
    } finally {
      controller = null;
    }
  };

  return merge(
    state,
    {
      get busy() {
        return busy();
      },
      get live() {
        return live();
      },
      get diff() {
        return diff();
      },
      get unchanged() {
        return unchanged();
      },
      get compressedSize() {
        return compressedSize();
      },
      get percentage() {
        return percentage();
      },
    },
    {
      clearFiles,
      showError,
      selectFiles,
      startOver,
      selectUpdate,
      chooseTarget,
      setSlug: (value: string | null) => set("slug", value),
      setExpiresAt: (value: string | null) => set("expiresAt", value),
      setPassword: (value: string) => set("password", value),
      setDescription: (value: string | null) => set("description", value),
      setNote: (value: string) => set("note", value),
      cancel,
      publish,
      takeOver,
    }
  );
};

const Upload = createContext<ReturnType<typeof useUploadState>>();

export const UploadProvider = (props: { children: JSX.Element }) => (
  <Upload value={useUploadState()}>{props.children}</Upload>
);

export const useUpload = () => useContext(Upload);
