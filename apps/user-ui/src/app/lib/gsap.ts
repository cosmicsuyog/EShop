'use client';

let registered: Promise<{ gsap: typeof import('gsap').gsap; ScrollTrigger: typeof import('gsap/ScrollTrigger').ScrollTrigger }> | undefined;

/** Loaded only by the dynamically imported homepage animation component. */
export function loadGsap() {
  registered ??= Promise.all([import('gsap'), import('gsap/ScrollTrigger'), import('@gsap/react')]).then(([core, trigger, react]) => {
    core.gsap.registerPlugin(trigger.ScrollTrigger, react.useGSAP);
    return { gsap: core.gsap, ScrollTrigger: trigger.ScrollTrigger };
  });
  return registered;
}
