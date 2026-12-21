import { errorMessage } from "@redoost/shared";
import type { SiteFile } from "@redoost/shared";
import { createEffect, createSignal } from "solid-js";
import type { Accessor } from "solid-js";

import { droppedFiles } from "./site-files";
import { useUpload } from "./upload";

const hasFiles = (event: DragEvent) =>
  event.dataTransfer?.types.includes("Files") ?? false;

const over = (event: DragEvent) => {
  if (hasFiles(event)) {
    event.preventDefault();
  }
};

export const usePageDrop = (
  accepts: Accessor<boolean>,
  onFiles?: (files: SiteFile[]) => void
) => {
  const upload = useUpload();
  const [dragging, setDragging] = createSignal(false);

  const receive = async (items: DataTransferItemList) => {
    try {
      const selected = await droppedFiles(items, upload.limits);
      (onFiles ?? upload.selectFiles)(selected);
    } catch (error) {
      upload.showError(errorMessage(error));
    }
  };

  createEffect(accepts, (accepting) => {
    // WARNING: track elements, not a count; a count breaks when an element is removed mid-drag
    const entered = new Set<Node>();

    const enter = (event: DragEvent) => {
      if (!hasFiles(event)) {
        return;
      }

      if (event.target instanceof Node) {
        entered.add(event.target);
      }

      setDragging(accepting);
    };

    const leave = (event: DragEvent) => {
      if (!hasFiles(event)) {
        return;
      }

      if (event.target instanceof Node) {
        entered.delete(event.target);
      }

      for (const node of entered) {
        if (!node.isConnected) {
          entered.delete(node);
        }
      }

      if (entered.size === 0) {
        setDragging(false);
      }
    };

    const drop = (event: DragEvent) => {
      if (!hasFiles(event)) {
        return;
      }

      event.preventDefault();
      entered.clear();
      setDragging(false);
      const items = event.dataTransfer?.items;

      if (accepting && items) {
        receive(items);
      }
    };

    addEventListener("dragenter", enter);
    addEventListener("dragover", over);
    addEventListener("dragleave", leave);
    addEventListener("drop", drop);

    return () => {
      removeEventListener("dragenter", enter);
      removeEventListener("dragover", over);
      removeEventListener("dragleave", leave);
      removeEventListener("drop", drop);
    };
  });

  return dragging;
};
