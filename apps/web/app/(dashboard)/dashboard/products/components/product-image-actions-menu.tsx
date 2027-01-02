"use client";

import {
  ArrowLeft,
  ArrowRight,
  Crop,
  Ellipsis,
  Eraser,
  ImageUp,
  Star,
  Trash2,
  WandSparkles,
} from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactElement } from "react";

import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@louez/ui";

interface ProductImageActionsMenuProps {
  /** The photo's place, from 0: names the button and bounds the moves. */
  index: number;
  count: number;
  /** An upload or an AI run holds the photos. */
  disabled?: boolean;
  /** Undefined where the action does not apply (a photo that no longer loads). */
  onEnhance?: () => void;
  enhanceLabel: string;
  onRemoveBackground?: () => void;
  removeBackgroundLabel: string;
  onRecrop?: () => void;
  /** Undefined where a button of its own stands beside the menu. */
  onReplace?: () => void;
  /** Moves the photo to another place; 0 makes it the main one. */
  onMove: (toIndex: number) => void;
  onDelete: () => void;
  /** Opens the menu in the small button's stead. */
  trigger?: ReactElement;
}

/**
 * Every action of one photo, behind one button: a 44px one a finger always
 * sees, and for a mouse or the keyboard the last of the tile's hover buttons.
 */
export const ProductImageActionsMenu = ({
  index,
  count,
  disabled,
  onEnhance,
  enhanceLabel,
  onRemoveBackground,
  removeBackgroundLabel,
  onRecrop,
  onReplace,
  onMove,
  onDelete,
  trigger,
}: ProductImageActionsMenuProps) => {
  const t = useTranslations("dashboard.products.form");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={disabled}
        render={
          trigger ?? (
            <Button
              type="button"
              variant="overlay"
              size="icon-sm"
              touch
              className="corner-s size-7"
              aria-label={t("imageActions", { position: index + 1 })}
            />
          )
        }
      >
        {trigger ? undefined : <Ellipsis className="size-4" />}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {onReplace && (
          <DropdownMenuItem onClick={onReplace}>
            <ImageUp />
            {t("imageReplace")}
          </DropdownMenuItem>
        )}
        {onRecrop && (
          <DropdownMenuItem onClick={onRecrop}>
            <Crop />
            {t("recropImage")}
          </DropdownMenuItem>
        )}
        {onEnhance && (
          <DropdownMenuItem onClick={onEnhance}>
            <WandSparkles />
            {enhanceLabel}
          </DropdownMenuItem>
        )}
        {onRemoveBackground && (
          <DropdownMenuItem onClick={onRemoveBackground}>
            <Eraser />
            {removeBackgroundLabel}
          </DropdownMenuItem>
        )}
        {count > 1 && (
          <>
            <DropdownMenuSeparator />
            {index > 0 && (
              <DropdownMenuItem onClick={() => onMove(0)}>
                <Star />
                {t("imageSetMain")}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem disabled={index === 0} onClick={() => onMove(index - 1)}>
              <ArrowLeft />
              {t("imageMoveForward")}
            </DropdownMenuItem>
            <DropdownMenuItem disabled={index === count - 1} onClick={() => onMove(index + 1)}>
              <ArrowRight />
              {t("imageMoveBack")}
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={onDelete}>
          <Trash2 />
          {t("removeImage")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
