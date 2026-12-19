export type FlyoutPlacement = "bottom-end" | "bottom-start" | "right-start";

export interface FlyoutRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface FlyoutPositionInput {
  anchor: FlyoutRect;
  panelWidth: number;
  panelHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  placement: FlyoutPlacement;
  offset: number;
  margin?: number;
  headerBottom?: number;
  sidebarRight?: number;
}

export interface FlyoutPosition {
  top: number;
  left: number;
  maxHeight: number;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

export function computeFlyoutPosition(input: FlyoutPositionInput): FlyoutPosition {
  const margin = input.margin ?? 8;
  const minTop = input.headerBottom !== undefined && input.headerBottom > 0
    ? input.headerBottom + input.offset
    : margin;
  const anchor = input.anchor;

  let left = anchor.left;
  let top = Math.max(anchor.bottom + input.offset, minTop);

  if (input.placement === "right-start") {
    left = anchor.right + input.offset;
    if (input.sidebarRight !== undefined && input.sidebarRight > 0) {
      left = Math.max(left, input.sidebarRight + input.offset);
    }
    top = Math.max(anchor.top, minTop);
    const spaceRight = input.viewportWidth - left - margin;
    if (spaceRight < input.panelWidth) {
      top = Math.max(anchor.bottom + input.offset, minTop);
      left = clamp(
        anchor.left,
        margin,
        Math.max(margin, input.viewportWidth - input.panelWidth - margin),
      );
    }
  } else if (input.placement === "bottom-end") {
    left = anchor.right - input.panelWidth;
  }

  let maxHeight = Math.max(
    160,
    Math.min(input.viewportHeight * 0.7, input.viewportHeight - top - margin),
  );
  const renderedHeight = Math.min(input.panelHeight, maxHeight);
  if (renderedHeight && top + renderedHeight > input.viewportHeight - margin) {
    const aboveTop = anchor.top - input.offset - renderedHeight;
    if (aboveTop >= minTop) {
      top = aboveTop;
      maxHeight = Math.max(
        160,
        Math.min(input.viewportHeight * 0.7, input.viewportHeight - top - margin),
      );
    }
  }

  left = clamp(
    left,
    margin,
    Math.max(margin, input.viewportWidth - input.panelWidth - margin),
  );

  return {
    top: Math.round(top),
    left: Math.round(left),
    maxHeight: Math.round(maxHeight),
  };
}
