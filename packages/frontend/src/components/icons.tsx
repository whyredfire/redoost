import type { JSX } from "@solidjs/web";
import {
  ArrowLeft as ArrowLeftNode,
  Bot as BotNode,
  CalendarClock as CalendarClockNode,
  Check as CheckNode,
  ChevronDown as ChevronDownNode,
  ChevronLeft as ChevronLeftNode,
  ChevronRight as ChevronRightNode,
  ChevronUp as ChevronUpNode,
  Circle as CircleNode,
  CircleCheck as CircleCheckNode,
  Copy as CopyNode,
  FolderUp as FolderUpNode,
  GitPullRequest as GitPullRequestNode,
  Minus as MinusNode,
  ExternalLink as ExternalLinkNode,
  Globe as GlobeNode,
  HardDrive as HardDriveNode,
  History as HistoryNode,
  Info as InfoNode,
  KeyRound as KeyRoundNode,
  LogIn as LogInNode,
  LogOut as LogOutNode,
  Monitor as MonitorNode,
  Moon as MoonNode,
  Palette as PaletteNode,
  Pause as PauseNode,
  Pencil as PencilNode,
  Play as PlayNode,
  Plus as PlusNode,
  Power as PowerNode,
  QrCode as QrCodeNode,
  RefreshCw as RefreshCwNode,
  Route as RouteNode,
  Search as SearchNode,
  Server as ServerNode,
  Settings as SettingsNode,
  Sun as SunNode,
  Trash2 as Trash2Node,
  UserRound as UserRoundNode,
  Users as UsersNode,
  X as XNode,
} from "lucide";
import type { IconNode } from "lucide";
import { omit } from "solid-js";

import { cn } from "@/lib/cn";

export type LucideIcon = (
  props: JSX.SvgSVGAttributes<SVGSVGElement>
) => JSX.Element;

const icon = (name: string, node: IconNode) => {
  // WARNING: this markup goes into innerHTML, so node must only ever be lucide's static icon data
  const markup = node
    .map(
      ([tag, attrs]) =>
        `<${tag} ${Object.entries(attrs)
          .map(([key, value]) => `${key}="${value}"`)
          .join(" ")}/>`
    )
    .join("");

  const Icon: LucideIcon = (props) => (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden={props["aria-label"] ? undefined : "true"}
      {...omit(props, "class")}
      class={cn("lucide", `lucide-${name}`, props.class)}
      innerHTML={markup}
    />
  );

  return Icon;
};

export const ArrowLeft = icon("arrow-left", ArrowLeftNode);
export const Bot = icon("bot", BotNode);
export const CalendarClock = icon("calendar-clock", CalendarClockNode);
export const Check = icon("check", CheckNode);
export const ChevronDown = icon("chevron-down", ChevronDownNode);
export const ChevronLeft = icon("chevron-left", ChevronLeftNode);
export const ChevronRight = icon("chevron-right", ChevronRightNode);
export const ChevronUp = icon("chevron-up", ChevronUpNode);
export const Circle = icon("circle", CircleNode);
export const CircleCheck = icon("circle-check", CircleCheckNode);
export const Copy = icon("copy", CopyNode);
export const FolderUp = icon("folder-up", FolderUpNode);
export const GitPullRequest = icon("git-pull-request", GitPullRequestNode);
export const Minus = icon("minus", MinusNode);
export const ExternalLink = icon("external-link", ExternalLinkNode);
export const Globe = icon("globe", GlobeNode);
export const HardDrive = icon("hard-drive", HardDriveNode);
export const History = icon("history", HistoryNode);
export const Info = icon("info", InfoNode);
export const KeyRound = icon("key-round", KeyRoundNode);
export const LogIn = icon("log-in", LogInNode);
export const LogOut = icon("log-out", LogOutNode);
export const Monitor = icon("monitor", MonitorNode);
export const Moon = icon("moon", MoonNode);
export const Palette = icon("palette", PaletteNode);
export const Pause = icon("pause", PauseNode);
export const Pencil = icon("pencil", PencilNode);
export const Play = icon("play", PlayNode);
export const Plus = icon("plus", PlusNode);
export const Power = icon("power", PowerNode);

export const QrCode = icon("qr-code", QrCodeNode);
export const RefreshCw = icon("refresh-cw", RefreshCwNode);
export const Route = icon("route", RouteNode);
export const Search = icon("search", SearchNode);
export const Server = icon("server", ServerNode);
export const Settings = icon("settings", SettingsNode);
export const Sun = icon("sun", SunNode);
export const Trash2 = icon("trash-2", Trash2Node);
export const UserRound = icon("user-round", UserRoundNode);
export const Users = icon("users", UsersNode);
export const X = icon("x", XNode);
export const XIcon = X;
export const CheckIcon = Check;
export const ChevronRightIcon = ChevronRight;
export const CircleIcon = Circle;
export const ChevronDownIcon = ChevronDown;
export const ChevronUpIcon = ChevronUp;
