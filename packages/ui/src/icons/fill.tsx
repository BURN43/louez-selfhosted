// The solid twins of the line icons (./line), for a glyph that has to hold its
// own on a picture: the key of a hero dialog on its sky. Phosphor, in
// `currentColor`.
import { ArrowsClockwiseIcon as ArrowsClockwise } from "@phosphor-icons/react/dist/ssr/ArrowsClockwise";
import { BarcodeIcon as Barcode } from "@phosphor-icons/react/dist/ssr/Barcode";
import { CalendarDotsIcon as CalendarDots } from "@phosphor-icons/react/dist/ssr/CalendarDots";
import { CalendarPlusIcon as CalendarPlus } from "@phosphor-icons/react/dist/ssr/CalendarPlus";
import { ChatTextIcon as ChatText } from "@phosphor-icons/react/dist/ssr/ChatText";
import { CheckCircleIcon as CheckCircle } from "@phosphor-icons/react/dist/ssr/CheckCircle";
import { ClockIcon as Clock } from "@phosphor-icons/react/dist/ssr/Clock";
import { CreditCardIcon as CreditCard } from "@phosphor-icons/react/dist/ssr/CreditCard";
import { DropIcon as Drop } from "@phosphor-icons/react/dist/ssr/Drop";
import { EraserIcon as Eraser } from "@phosphor-icons/react/dist/ssr/Eraser";
import { FileTextIcon as FileText } from "@phosphor-icons/react/dist/ssr/FileText";
import { FingerprintIcon as Fingerprint } from "@phosphor-icons/react/dist/ssr/Fingerprint";
import { InfinityIcon } from "@phosphor-icons/react/dist/ssr/Infinity";
import { KeyIcon as Key } from "@phosphor-icons/react/dist/ssr/Key";
import { LinkIcon as Link } from "@phosphor-icons/react/dist/ssr/Link";
import { ListChecksIcon as ListChecks } from "@phosphor-icons/react/dist/ssr/ListChecks";
import { MapPinIcon as MapPin } from "@phosphor-icons/react/dist/ssr/MapPin";
import { PackageIcon as Package } from "@phosphor-icons/react/dist/ssr/Package";
import { PauseIcon as Pause } from "@phosphor-icons/react/dist/ssr/Pause";
import { RobotIcon as Robot } from "@phosphor-icons/react/dist/ssr/Robot";
import { ShieldCheckIcon as ShieldCheck } from "@phosphor-icons/react/dist/ssr/ShieldCheck";
import { SparkleIcon as Sparkle } from "@phosphor-icons/react/dist/ssr/Sparkle";
import { StackIcon as Stack } from "@phosphor-icons/react/dist/ssr/Stack";
import { TagIcon as Tag } from "@phosphor-icons/react/dist/ssr/Tag";
import { TimerIcon as Timer } from "@phosphor-icons/react/dist/ssr/Timer";
import { VideoCameraIcon as VideoCamera } from "@phosphor-icons/react/dist/ssr/VideoCamera";
import { WarningIcon as Warning } from "@phosphor-icons/react/dist/ssr/Warning";
import { WaveformIcon as Waveform } from "@phosphor-icons/react/dist/ssr/Waveform";
import { WrenchIcon as Wrench } from "@phosphor-icons/react/dist/ssr/Wrench";

import { fillIcon } from "./icon.phosphor";

// A unit's barcode, also the « units » stock option.
export const UnitBarcodeFillIcon = /* @__PURE__ */ fillIcon(Barcode, "bold");
export const ProductReadyFillIcon = /* @__PURE__ */ fillIcon(Package);
// A season's run of dates.
export const PeriodFillIcon = /* @__PURE__ */ fillIcon(CalendarDots);
export const DurationPricingFillIcon = /* @__PURE__ */ fillIcon(Timer);
export const CalendarSyncFillIcon = /* @__PURE__ */ fillIcon(CalendarPlus);
export const MessageFillIcon = /* @__PURE__ */ fillIcon(ChatText);
export const DoneFillIcon = /* @__PURE__ */ fillIcon(CheckCircle);
export const TimeWindowFillIcon = /* @__PURE__ */ fillIcon(Clock);
export const BillingFillIcon = /* @__PURE__ */ fillIcon(CreditCard);
export const QuantityStockFillIcon = /* @__PURE__ */ fillIcon(Stack);
export const ConsumableStockFillIcon = /* @__PURE__ */ fillIcon(Drop);
export const BackgroundRemovalFillIcon = /* @__PURE__ */ fillIcon(Eraser);
export const InvoiceFillIcon = /* @__PURE__ */ fillIcon(FileText);
export const PasskeyFillIcon = /* @__PURE__ */ fillIcon(Fingerprint, "bold");
export const UntrackedStockFillIcon = /* @__PURE__ */ fillIcon(InfinityIcon, "bold");
export const KeyFillIcon = /* @__PURE__ */ fillIcon(Key);
export const LinkFillIcon = /* @__PURE__ */ fillIcon(Link, "bold");
export const ChecklistFillIcon = /* @__PURE__ */ fillIcon(ListChecks, "bold");
export const LocationFillIcon = /* @__PURE__ */ fillIcon(MapPin);
export const PausedFillIcon = /* @__PURE__ */ fillIcon(Pause);
export const AutoRenewFillIcon = /* @__PURE__ */ fillIcon(ArrowsClockwise, "bold");
export const AgentFillIcon = /* @__PURE__ */ fillIcon(Robot);
export const InsuranceFillIcon = /* @__PURE__ */ fillIcon(ShieldCheck);
export const AiFillIcon = /* @__PURE__ */ fillIcon(Sparkle);
export const FlatRatePricingFillIcon = /* @__PURE__ */ fillIcon(Tag);
export const WarningFillIcon = /* @__PURE__ */ fillIcon(Warning);
export const VideoFillIcon = /* @__PURE__ */ fillIcon(VideoCamera);
export const VoiceFillIcon = /* @__PURE__ */ fillIcon(Waveform, "bold");
export const MaintenanceFillIcon = /* @__PURE__ */ fillIcon(Wrench);
