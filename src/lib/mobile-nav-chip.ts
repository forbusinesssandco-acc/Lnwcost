export const MOBILE_NAV_CHIP_TOP_Y = 8;
export const MOBILE_NAV_CHIP_SCROLL_DELTA = 10;

export type MobileNavScrollCompactState = {
  scrollCompact: boolean;
  pinnedOpen: boolean;
  lastScrollY: number;
};

/** Direction-based compact: down shrinks (clears pin), up expands, top resets all. */
export function mobileNavScrollCompactStep(
  scrollY: number,
  state: MobileNavScrollCompactState,
): MobileNavScrollCompactState {
  if (scrollY <= MOBILE_NAV_CHIP_TOP_Y) {
    return { scrollCompact: false, pinnedOpen: false, lastScrollY: scrollY };
  }
  const dy = scrollY - state.lastScrollY;
  if (dy > MOBILE_NAV_CHIP_SCROLL_DELTA) {
    return { scrollCompact: true, pinnedOpen: false, lastScrollY: scrollY };
  }
  if (dy < -MOBILE_NAV_CHIP_SCROLL_DELTA) {
    return { scrollCompact: false, pinnedOpen: state.pinnedOpen, lastScrollY: scrollY };
  }
  return { ...state, lastScrollY: scrollY };
}

export function mobileNavChipVisible(state: Pick<MobileNavScrollCompactState, "scrollCompact" | "pinnedOpen">) {
  return state.scrollCompact && !state.pinnedOpen;
}