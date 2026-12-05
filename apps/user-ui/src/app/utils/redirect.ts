let redirectHandler: (() => void) | null = null;

export const setRedirectHandler = (handler: (() => void) | null) => {
  redirectHandler = handler;
};

export const runRedirectToLogin = () => {
  redirectHandler?.();
};
