/**
 * Pure layout & scaling calculation helpers shared by the content engine and tests.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.ScreenFitMath = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const MIN_SCALE = 0.3;
  const MAX_SCALE = 1.5;
  const OVERFLOW_TOLERANCE_PX = 2;

  function clamp(value, min, max) {
    if (!Number.isFinite(value)) return min;
    return Math.min(max, Math.max(min, value));
  }

  /**
   * Compute optimal proportional scale ratio to fit a fixed-width layout into viewportWidth.
   */
  function computeScaleRatio(viewportWidth, contentWidth, customScale = 0) {
    if (customScale && customScale > 0) {
      return Number(clamp(customScale, MIN_SCALE, MAX_SCALE).toFixed(3));
    }
    if (!viewportWidth || viewportWidth <= 0 || !contentWidth || contentWidth <= 0) {
      return 1;
    }
    if (contentWidth <= viewportWidth + OVERFLOW_TOLERANCE_PX) {
      return 1;
    }
    // Leave a tiny 2px safety margin so subpixel rounding doesn't trigger a horizontal scrollbar
    const raw = (viewportWidth - 2) / contentWidth;
    return Number(clamp(raw, MIN_SCALE, 1).toFixed(3));
  }

  /**
   * Determine whether a page still has meaningful horizontal overflow after reflow.
   */
  function hasSignificantOverflow(viewportWidth, scrollWidth, thresholdRatio = 1.04) {
    if (!viewportWidth || viewportWidth <= 0 || !scrollWidth) return false;
    return scrollWidth > viewportWidth + OVERFLOW_TOLERANCE_PX && scrollWidth > viewportWidth * thresholdRatio;
  }

  /**
   * Decide final adaptation strategy given settings and measured widths.
   * Returns { strategy: 'none'|'reflow'|'scale', scaleRatio: number }
   */
  function chooseStrategy({
    effectiveMode,
    viewportWidth,
    initialContentWidth,
    postReflowContentWidth,
    customScale = 0,
    maxReadableWidth = 0,
    minFontSize = 0,
  }) {
    if (effectiveMode === 'off') {
      return { strategy: 'none', scaleRatio: 1 };
    }

    if (effectiveMode === 'scale') {
      const ratio = computeScaleRatio(viewportWidth, initialContentWidth, customScale);
      return {
        strategy: ratio !== 1 ? 'scale' : 'none',
        scaleRatio: ratio,
      };
    }

    if (effectiveMode === 'reflow') {
      const needsStyle =
        initialContentWidth > viewportWidth + OVERFLOW_TOLERANCE_PX ||
        (maxReadableWidth > 0 && viewportWidth > maxReadableWidth) ||
        minFontSize > 0;
      return {
        strategy: needsStyle ? 'reflow' : 'none',
        scaleRatio: 1,
      };
    }

    // 'auto' mode:
    // 1. If custom scale is explicitly configured, apply scale.
    if (customScale && customScale > 0) {
      const ratio = computeScaleRatio(viewportWidth, initialContentWidth, customScale);
      return { strategy: ratio !== 1 ? 'scale' : 'none', scaleRatio: ratio };
    }

    // 2. If reflow eliminated overflow (or page had none but readability options are set)
    const afterWidth = postReflowContentWidth || initialContentWidth;
    const stillOverflows = hasSignificantOverflow(viewportWidth, afterWidth, 1.05);

    if (stillOverflows) {
      const ratio = computeScaleRatio(viewportWidth, initialContentWidth, 0);
      if (ratio < 0.98) {
        return { strategy: 'scale', scaleRatio: ratio };
      }
    }

    const hadOverflow = initialContentWidth > viewportWidth + OVERFLOW_TOLERANCE_PX;
    const hasReadingEnhancements =
      (maxReadableWidth > 0 && viewportWidth > maxReadableWidth) || minFontSize > 0;

    if (hadOverflow || hasReadingEnhancements) {
      return { strategy: 'reflow', scaleRatio: 1 };
    }

    return { strategy: 'none', scaleRatio: 1 };
  }

  return {
    MIN_SCALE,
    MAX_SCALE,
    OVERFLOW_TOLERANCE_PX,
    clamp,
    computeScaleRatio,
    hasSignificantOverflow,
    chooseStrategy,
  };
});
