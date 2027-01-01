export const RAZORPAY_CHECKOUT_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';

export interface RazorpayCheckoutOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description?: string | undefined;
  order_id?: string | undefined;
  subscription_id?: string | undefined;
  prefill?:
    | {
        name?: string | undefined;
        email?: string | undefined;
      }
    | undefined;
  theme?: { color?: string } | undefined;
  handler: (response: {
    razorpay_payment_id: string;
    razorpay_order_id?: string;
    razorpay_subscription_id?: string;
    razorpay_signature?: string;
  }) => void;
  modal?:
    | {
        ondismiss?: () => void;
      }
    | undefined;
}

export interface RazorpayInstance {
  open: () => void;
  on?: (event: string, cb: (payload: unknown) => void) => void;
}

export interface CheckoutAdapter {
  openCheckout: (options: RazorpayCheckoutOptions) => Promise<void>;
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayCheckoutOptions) => RazorpayInstance;
  }
}

let inflightLoaderPromise: Promise<void> | null = null;

export function resetRazorpayLoaderForTest(): void {
  inflightLoaderPromise = null;
}

export function loadRazorpayCheckoutScript(): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Razorpay Checkout is only available in browser contexts.'));
  }

  if (typeof window.Razorpay === 'function') {
    return Promise.resolve();
  }

  if (inflightLoaderPromise) {
    return inflightLoaderPromise;
  }

  const existing = document.querySelector<HTMLScriptElement>(
    `script[src="${RAZORPAY_CHECKOUT_SCRIPT_URL}"], script[data-cc-razorpay="true"]`,
  );

  inflightLoaderPromise = new Promise<void>((resolve, reject) => {
    if (existing) {
      if (existing.dataset.loaded === 'true' && typeof window.Razorpay === 'function') {
        resolve();
        return;
      }
      existing.addEventListener(
        'load',
        () => {
          existing.dataset.loaded = 'true';
          resolve();
        },
        { once: true },
      );
      existing.addEventListener(
        'error',
        () => {
          inflightLoaderPromise = null;
          reject(
            new Error(
              'Unable to load Razorpay Checkout. Check your internet connection or ad-blocker.',
            ),
          );
        },
        { once: true },
      );
      return;
    }

    const script = document.createElement('script');
    script.src = RAZORPAY_CHECKOUT_SCRIPT_URL;
    script.async = true;
    script.dataset.ccRazorpay = 'true';

    script.addEventListener(
      'load',
      () => {
        script.dataset.loaded = 'true';
        if (typeof window.Razorpay === 'function') {
          resolve();
        } else {
          inflightLoaderPromise = null;
          reject(new Error('Razorpay SDK loaded without initializing window.Razorpay.'));
        }
      },
      { once: true },
    );

    script.addEventListener(
      'error',
      () => {
        inflightLoaderPromise = null;
        reject(new Error('Razorpay Checkout script failed to load (network or CSP blocked).'));
      },
      { once: true },
    );

    document.head.appendChild(script);
  });

  return inflightLoaderPromise;
}

export function createBrowserRazorpayAdapter(): CheckoutAdapter {
  return {
    async openCheckout(options: RazorpayCheckoutOptions): Promise<void> {
      await loadRazorpayCheckoutScript();
      const RazorpayCtor = window.Razorpay;
      if (typeof RazorpayCtor !== 'function') {
        throw new Error('Razorpay Checkout is unavailable in this browser.');
      }
      let dismissed = false;
      const triggerDismiss = () => {
        if (dismissed) return;
        dismissed = true;
        options.modal?.ondismiss?.();
      };
      const wrappedOptions: RazorpayCheckoutOptions = {
        ...options,
        modal: {
          ...options.modal,
          ondismiss: triggerDismiss,
        },
      };
      const instance = new RazorpayCtor(wrappedOptions);
      instance.on?.('payment.failed', triggerDismiss);
      instance.open();
    },
  };
}
