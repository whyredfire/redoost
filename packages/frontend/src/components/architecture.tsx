import { animate } from "motion";
import { createEffect, createSignal, For, onSettled, untrack } from "solid-js";

import { ease } from "@/components/detent/lib/motion";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";
import { draw, stages } from "@/lib/architecture";
import type { Flow, Light, Pose } from "@/lib/architecture";
import { useReducedMotion } from "@/lib/motion";

const paths: { flow: Flow; label: string; text: string }[] = [
  {
    flow: "publish",
    label: "Publish a site",
    text: "The API checks the limits and signs each upload. The files then go straight to storage, through a gap in the services layer.",
  },
  {
    flow: "open",
    label: "Open a link",
    text: "Nginx asks the API which version is live, then serves it from storage. If the API goes down, recently opened sites stay up.",
  },
];

const mix = (from: Pose, to: Pose, t: number) => {
  const at = (key: keyof Pose) => from[key] + (to[key] - from[key]) * t;

  const pose: Pose = {
    turn: at("turn"),
    tilt: at("tilt"),
    spread: at("spread"),
    lift: at("lift"),
    scale: at("scale"),
  };

  return pose;
};

export const Architecture = () => {
  let figure!: HTMLDivElement;
  const reduceMotion = useReducedMotion();
  const [flow, setFlow] = createSignal<Flow>("publish");

  const [pose, setPose] = createSignal(
    reduceMotion() ? stages.layers : stages.flat
  );

  const [light, setLight] = createSignal<Light>({ publish: 1, open: 0 });

  createEffect(flow, (next) => {
    const from = untrack(light);

    if (from[next] === 1) {
      return;
    }

    const to: Light = { publish: 0, open: 0, [next]: 1 };

    if (untrack(reduceMotion)) {
      setLight(to);

      return;
    }

    const options = { duration: 1.2, ease: ease.inOut };

    const travel = animate(0, 1, {
      ...options,
      onUpdate: (t) => {
        const at = (key: Flow) =>
          from[key] +
          (to[key] - from[key]) * (to[key] ? t : Math.min(1, t * 2));

        setLight({ publish: at("publish"), open: at("open") });
      },
    });

    const blur = animate(
      figure,
      { filter: [null, "blur(5px)", "blur(0px)"] },
      { ...options, times: [0, 0.3, 1] }
    );

    return () => {
      travel.stop();
      blur.stop();
    };
  });

  onSettled(() => {
    if (reduceMotion()) {
      return;
    }

    let stopped = false;
    let running: ReturnType<typeof animate> | undefined;

    const move = async (from: Pose, to: Pose, delay: number) => {
      const controls = animate(0, 1, {
        duration: 1.1,
        delay,
        ease: ease.inOut,
        onUpdate: (t) => setPose(mix(from, to, t)),
      });

      running = controls;
      await controls;
    };

    const play = async () => {
      await move(stages.flat, stages.slab, 0.8);

      if (!stopped) {
        await move(stages.slab, stages.layers, 0.5);
      }
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          observer.disconnect();
          void play();
        }
      },
      { rootMargin: "0px 0px -65% 0px" }
    );

    observer.observe(figure);

    return () => {
      stopped = true;
      observer.disconnect();
      running?.stop();
    };
  });

  return (
    <section class="grid items-center gap-8 border-t py-14 md:grid-cols-[2fr_3fr] md:gap-12">
      <div class="space-y-6">
        <div class="space-y-3">
          <h2 class="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
            Your files never touch the API.
          </h2>
          <p class="text-muted-foreground max-w-md text-balance">
            It decides who can publish and which version is live. The files go
            around it.
          </p>
        </div>
        <Tabs
          value={flow()}
          onValueChange={(value: Flow | null) => value && setFlow(value)}
        >
          <TabsList aria-label="Show the path to">
            <For each={paths}>
              {(path) => <TabsTab value={path.flow}>{path.label}</TabsTab>}
            </For>
          </TabsList>
          <For each={paths}>
            {(path) => (
              <TabsPanel
                value={path.flow}
                class="text-muted-foreground animate-rise mt-4 min-h-16 max-w-md text-sm text-pretty motion-reduce:animate-none"
              >
                {path.text}
              </TabsPanel>
            )}
          </For>
        </Tabs>
      </div>
      <div ref={figure} aria-hidden="true">
        <svg
          viewBox="-405 -425 810 850"
          class="architecture mx-auto block w-full max-w-2xl"
          innerHTML={draw(pose(), light())}
        />
      </div>
    </section>
  );
};
