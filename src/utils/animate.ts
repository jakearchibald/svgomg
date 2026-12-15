/** Animates from the given keyframe to the element's current style. */
export function animateFrom(
  element: Element,
  from: PropertyIndexedKeyframes,
  options: KeyframeAnimationOptions,
) {
  return element.animate(
    { ...from, offset: 0 },
    { ...options, fill: 'backwards' },
  );
}
