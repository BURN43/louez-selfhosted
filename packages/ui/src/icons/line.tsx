// The line icons of the dashboard navigation (sidebar rows, phone tab bar, bell,
// settings nav, header): Phosphor, regular, in `currentColor`, so a row tints
// its icon with plain text utilities (pierre at rest, Outremer when current).
// The duotone set (./glass) stays for illustrations only.
import { BellIcon as Bell } from "@phosphor-icons/react/dist/ssr/Bell";
import { BriefcaseIcon as Briefcase } from "@phosphor-icons/react/dist/ssr/Briefcase";
import { CalendarBlankIcon as CalendarBlank } from "@phosphor-icons/react/dist/ssr/CalendarBlank";
import { CalendarCheckIcon as CalendarCheck } from "@phosphor-icons/react/dist/ssr/CalendarCheck";
import { CalendarXIcon as CalendarX } from "@phosphor-icons/react/dist/ssr/CalendarX";
import { ChartBarIcon as ChartBar } from "@phosphor-icons/react/dist/ssr/ChartBar";
import { ChatCircleIcon as ChatCircle } from "@phosphor-icons/react/dist/ssr/ChatCircle";
import { ChatCircleDotsIcon as ChatCircleDots } from "@phosphor-icons/react/dist/ssr/ChatCircleDots";
import { CheckCircleIcon as CheckCircle } from "@phosphor-icons/react/dist/ssr/CheckCircle";
import { CreditCardIcon as CreditCard } from "@phosphor-icons/react/dist/ssr/CreditCard";
import { EnvelopeSimpleIcon as EnvelopeSimple } from "@phosphor-icons/react/dist/ssr/EnvelopeSimple";
import { FileTextIcon as FileText } from "@phosphor-icons/react/dist/ssr/FileText";
import { FileXIcon as FileX } from "@phosphor-icons/react/dist/ssr/FileX";
import { GavelIcon as Gavel } from "@phosphor-icons/react/dist/ssr/Gavel";
import { GearIcon as Gear } from "@phosphor-icons/react/dist/ssr/Gear";
import { HandArrowUpIcon as HandArrowUp } from "@phosphor-icons/react/dist/ssr/HandArrowUp";
import { HandCoinsIcon as HandCoins } from "@phosphor-icons/react/dist/ssr/HandCoins";
import { HandshakeIcon as Handshake } from "@phosphor-icons/react/dist/ssr/Handshake";
import { HourglassIcon as Hourglass } from "@phosphor-icons/react/dist/ssr/Hourglass";
import { HouseIcon as House } from "@phosphor-icons/react/dist/ssr/House";
import { MegaphoneIcon as Megaphone } from "@phosphor-icons/react/dist/ssr/Megaphone";
import { NotePencilIcon as NotePencil } from "@phosphor-icons/react/dist/ssr/NotePencil";
import { PackageIcon as Package } from "@phosphor-icons/react/dist/ssr/Package";
import { QuestionIcon as Question } from "@phosphor-icons/react/dist/ssr/Question";
import { ReceiptIcon as Receipt } from "@phosphor-icons/react/dist/ssr/Receipt";
import { ShieldCheckIcon as ShieldCheck } from "@phosphor-icons/react/dist/ssr/ShieldCheck";
import { SidebarSimpleIcon as SidebarSimple } from "@phosphor-icons/react/dist/ssr/SidebarSimple";
import { SparkleIcon as Sparkle } from "@phosphor-icons/react/dist/ssr/Sparkle";
import { SquaresFourIcon as SquaresFour } from "@phosphor-icons/react/dist/ssr/SquaresFour";
import { StorefrontIcon as Storefront } from "@phosphor-icons/react/dist/ssr/Storefront";
import { UserPlusIcon as UserPlus } from "@phosphor-icons/react/dist/ssr/UserPlus";
import { UsersIcon as Users } from "@phosphor-icons/react/dist/ssr/Users";
import { WaveformIcon as Waveform } from "@phosphor-icons/react/dist/ssr/Waveform";
import { WrenchIcon as Wrench } from "@phosphor-icons/react/dist/ssr/Wrench";
import { XCircleIcon as XCircle } from "@phosphor-icons/react/dist/ssr/XCircle";

import { lineIcon } from "./icon.phosphor";

export const NotificationsLineIcon = /* @__PURE__ */ lineIcon(Bell);
// The online advisor: the AI answering on the storefront, a chat bubble mid-reply.
export const AdvisorLineIcon = /* @__PURE__ */ lineIcon(ChatCircleDots);
export const ProductLineIcon = /* @__PURE__ */ lineIcon(Package);
export const ServiceLineIcon = /* @__PURE__ */ lineIcon(Wrench);
export const ReservationsLineIcon = /* @__PURE__ */ lineIcon(CalendarBlank);
export const AnalyticsLineIcon = /* @__PURE__ */ lineIcon(ChartBar);
export const HelpLineIcon = /* @__PURE__ */ lineIcon(Question);
export const BillingLineIcon = /* @__PURE__ */ lineIcon(CreditCard);
export const SettingsLineIcon = /* @__PURE__ */ lineIcon(Gear);
export const MenuLineIcon = /* @__PURE__ */ lineIcon(SquaresFour);
export const HomeLineIcon = /* @__PURE__ */ lineIcon(House);
// « Se faire connaître »: a megaphone, the plain reading of the section.
export const VisibilityLineIcon = /* @__PURE__ */ lineIcon(Megaphone);
export const CommunicationLineIcon = /* @__PURE__ */ lineIcon(ChatCircle);
export const StoreLineIcon = /* @__PURE__ */ lineIcon(Storefront);
export const SidebarLineIcon = /* @__PURE__ */ lineIcon(SidebarSimple);
export const WhatsNewLineIcon = /* @__PURE__ */ lineIcon(Sparkle);
// The nav's Équipe: a briefcase, so it never mirrors Clients' people.
export const CollaboratorsLineIcon = /* @__PURE__ */ lineIcon(Briefcase);
export const CustomersLineIcon = /* @__PURE__ */ lineIcon(Users);
// The voice agent: the waveform of the fill set's VoiceFillIcon, in line.
export const VoiceAgentLineIcon = /* @__PURE__ */ lineIcon(Waveform);
// A reservation's status, the glyph of its tile in the list
// (`ReservationStatusTile`): told by the rental's own moments.
export const StatusPendingLineIcon = /* @__PURE__ */ lineIcon(Hourglass);
export const StatusQuoteLineIcon = /* @__PURE__ */ lineIcon(NotePencil);
export const StatusConfirmedLineIcon = /* @__PURE__ */ lineIcon(CalendarCheck);
export const StatusOngoingLineIcon = /* @__PURE__ */ lineIcon(HandArrowUp);
export const StatusCompletedLineIcon = /* @__PURE__ */ lineIcon(CheckCircle);
export const StatusCancelledLineIcon = /* @__PURE__ */ lineIcon(CalendarX);
export const StatusRejectedLineIcon = /* @__PURE__ */ lineIcon(XCircle);
export const StatusDeclinedLineIcon = /* @__PURE__ */ lineIcon(FileX);
// « À vérifier »: each kind of item, by what it is about.
export const DisputeLineIcon = /* @__PURE__ */ lineIcon(Gavel);
export const RefundLineIcon = /* @__PURE__ */ lineIcon(HandCoins);
export const CreditNoteLineIcon = /* @__PURE__ */ lineIcon(Receipt);
export const DepositLineIcon = /* @__PURE__ */ lineIcon(ShieldCheck);
export const InvoiceLineIcon = /* @__PURE__ */ lineIcon(FileText);
export const MessageNotSentLineIcon = /* @__PURE__ */ lineIcon(EnvelopeSimple);
export const InvitationLineIcon = /* @__PURE__ */ lineIcon(UserPlus);
export const PartnerLineIcon = /* @__PURE__ */ lineIcon(Handshake);

export type { IconProps as LineIconProps } from "./icon.phosphor";
