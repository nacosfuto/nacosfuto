import { MOTION_DURATIONS, MOTION_EASINGS, MOTION_STAGGERS } from './presets.js';

export const baseTransition = {
  duration: MOTION_DURATIONS.base,
  ease: MOTION_EASINGS.framer
};

export const fastTransition = {
  duration: MOTION_DURATIONS.fast,
  ease: MOTION_EASINGS.framer
};

export const fadeInVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: baseTransition
  },
  exit: {
    opacity: 0,
    transition: { duration: MOTION_DURATIONS.instant, ease: MOTION_EASINGS.framerExit }
  }
};

export const slideUpVariants = {
  hidden: { opacity: 0, y: 16 },
  visible: {
    opacity: 1,
    y: 0,
    transition: baseTransition
  },
  exit: {
    opacity: 0,
    y: -8,
    transition: { duration: MOTION_DURATIONS.fast, ease: MOTION_EASINGS.framerExit }
  }
};

export const pageTransitionVariants = {
  fadeSlide: {
    initial: { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0, transition: { duration: 0.28, ease: MOTION_EASINGS.framer } },
    exit: { opacity: 0, y: -4, transition: { duration: 0.16, ease: MOTION_EASINGS.framerExit } }
  },
  subtleFade: {
    initial: { opacity: 0, y: 4 },
    animate: { opacity: 1, y: 0, transition: { duration: 0.2, ease: MOTION_EASINGS.framer } },
    exit: { opacity: 0, transition: { duration: 0.12, ease: MOTION_EASINGS.framerExit } }
  },
  instantFade: {
    initial: { opacity: 0 },
    animate: { opacity: 1, transition: { duration: 0.16, ease: MOTION_EASINGS.framer } },
    exit: { opacity: 0, transition: { duration: 0.1, ease: MOTION_EASINGS.framerExit } }
  }
};

export const modalBackdropVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.2, ease: 'easeOut' } },
  exit: { opacity: 0, transition: { duration: 0.15, ease: 'easeIn' } }
};

export const modalDialogVariants = {
  hidden: { opacity: 0, scale: 0.97, y: 10 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { duration: 0.24, ease: MOTION_EASINGS.framer }
  },
  exit: {
    opacity: 0,
    scale: 0.98,
    y: 6,
    transition: { duration: 0.16, ease: MOTION_EASINGS.framerExit }
  }
};

export const drawerVariants = {
  left: {
    hidden: { x: '-100%' },
    visible: { x: 0, transition: { duration: 0.28, ease: MOTION_EASINGS.framer } },
    exit: { x: '-100%', transition: { duration: 0.2, ease: MOTION_EASINGS.framerExit } }
  },
  right: {
    hidden: { x: '100%' },
    visible: { x: 0, transition: { duration: 0.28, ease: MOTION_EASINGS.framer } },
    exit: { x: '100%', transition: { duration: 0.2, ease: MOTION_EASINGS.framerExit } }
  }
};

export const dropdownVariants = {
  hidden: { opacity: 0, y: -6, scale: 0.98 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.18, ease: MOTION_EASINGS.framer }
  },
  exit: {
    opacity: 0,
    y: -4,
    scale: 0.98,
    transition: { duration: 0.12, ease: MOTION_EASINGS.framerExit }
  }
};

export const accordionVariants = {
  hidden: { opacity: 0, height: 0, overflow: 'hidden' },
  visible: {
    opacity: 1,
    height: 'auto',
    overflow: 'hidden',
    transition: { duration: 0.24, ease: MOTION_EASINGS.framer }
  },
  exit: {
    opacity: 0,
    height: 0,
    overflow: 'hidden',
    transition: { duration: 0.18, ease: MOTION_EASINGS.framerExit }
  }
};

export const staggerContainerVariants = (stagger = MOTION_STAGGERS.base, delayChildren = 0) => ({
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: stagger,
      delayChildren
    }
  }
});

export const staggerItemVariants = {
  hidden: { opacity: 0, y: 14 },
  visible: {
    opacity: 1,
    y: 0,
    transition: baseTransition
  }
};

export const interactiveCardProps = {
  whileHover: { y: -3, transition: { duration: 0.2, ease: MOTION_EASINGS.framer } },
  whileTap: { scale: 0.99, transition: { duration: 0.1 } }
};

export const interactiveButtonProps = {
  whileTap: { scale: 0.97, transition: { duration: 0.1 } }
};
