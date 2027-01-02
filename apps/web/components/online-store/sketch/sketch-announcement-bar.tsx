import { AnimatePresence, motion } from "framer-motion";

import { SKETCH_TRANSITION } from "./sketch-palette";

interface SketchAnnouncementBarProps {
  enabled: boolean;
  text: string;
  reduceMotion: boolean;
}

/** The one line above the header, at its real height; slides in when the switch goes on. */
export const SketchAnnouncementBar = ({
  enabled,
  text,
  reduceMotion,
}: SketchAnnouncementBarProps) => {
  const visible = enabled && text.trim() !== "";

  return (
    <AnimatePresence initial={false}>
      {visible ? (
        <motion.div
          key="announcement"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={reduceMotion ? { duration: 0 } : SKETCH_TRANSITION}
          className="overflow-hidden"
          data-slot="sketch-announcement"
        >
          <p className="truncate bg-[#111111] px-xl py-m text-center text-body-m text-white">
            {text}
          </p>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
};
