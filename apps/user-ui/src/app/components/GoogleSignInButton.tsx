'use client';

import Script from 'next/script';
import { useEffect, useRef, useState } from 'react';
import { getApiErrorMessage, requestGoogleSignInChallenge } from '../lib/authApi';

type GoogleCredentialResponse = { credential?: string };
type GoogleButtonOptions = {
  theme: 'outline';
  size: 'large';
  shape: 'rectangular';
  text: 'continue_with';
  logo_alignment: 'left';
  width: number;
};

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (options: {
            client_id: string;
            nonce: string;
            callback: (response: GoogleCredentialResponse) => void;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: GoogleButtonOptions
          ) => void;
        };
      };
    };
  }
}

type GoogleSignInButtonProps = {
  onCredential: (credential: string, nonce: string) => Promise<boolean>;
  disabled?: boolean;
};

export function GoogleSignInButton({
  onCredential,
  disabled = false,
}: GoogleSignInButtonProps) {
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() ?? '';
  const buttonRef = useRef<HTMLDivElement>(null);
  const onCredentialRef = useRef(onCredential);
  const nonceRef = useRef<string | null>(null);
  const initializedRef = useRef(false);
  const challengePromiseRef = useRef<Promise<string> | null>(null);
  const [scriptReady, setScriptReady] = useState(false);
  const [scriptFailed, setScriptFailed] = useState(false);
  const [challengeReady, setChallengeReady] = useState(false);
  const [challengeFailed, setChallengeFailed] = useState(false);
  const [challengeError, setChallengeError] = useState('');
  const [retryAttempt, setRetryAttempt] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    onCredentialRef.current = onCredential;
  }, [onCredential]);

  function initializeWithNonce(nonce: string) {
    if (!clientId || !window.google) {
      throw new Error('Google Identity Services is not available.');
    }
    nonceRef.current = nonce;
    window.google.accounts.id.initialize({
      client_id: clientId,
      nonce,
      callback: (response) => {
        const activeNonce = nonceRef.current;
        nonceRef.current = null;
        if (!response.credential || !activeNonce) return;

        setIsProcessing(true);
        void onCredentialRef
          .current(response.credential, activeNonce)
          .then(async (didSignIn) => {
            if (!didSignIn) {
              const nextNonce = await requestGoogleSignInChallenge();
              initializeWithNonce(nextNonce);
              setChallengeFailed(false);
              setChallengeReady(true);
            }
          })
          .catch((error) => {
            initializedRef.current = false;
            setChallengeReady(false);
            setChallengeFailed(true);
            setChallengeError(getApiErrorMessage(error));
          })
          .finally(() => setIsProcessing(false));
      },
    });
    initializedRef.current = true;
  }

  useEffect(() => {
    if (!clientId || !scriptReady || !window.google || initializedRef.current) {
      return;
    }

    let isMounted = true;
    const challengePromise =
      challengePromiseRef.current ?? requestGoogleSignInChallenge();
    challengePromiseRef.current = challengePromise;

    void challengePromise
      .then((nonce) => {
        if (!isMounted || initializedRef.current) return;
        initializeWithNonce(nonce);
        setChallengeReady(true);
        setChallengeFailed(false);
      })
      .catch((error) => {
        if (isMounted) {
          setChallengeFailed(true);
          setChallengeError(getApiErrorMessage(error));
        }
      })
      .finally(() => {
        if (challengePromiseRef.current === challengePromise) {
          challengePromiseRef.current = null;
        }
      });

    return () => {
      isMounted = false;
    };
  }, [clientId, scriptReady, retryAttempt]);

  useEffect(() => {
    const mount = buttonRef.current;
    if (
      !clientId ||
      !scriptReady ||
      !challengeReady ||
      !initializedRef.current ||
      !window.google ||
      !mount ||
      disabled ||
      isProcessing
    ) {
      return;
    }

    mount.replaceChildren();
    window.google.accounts.id.renderButton(mount, {
      theme: 'outline',
      size: 'large',
      shape: 'rectangular',
      text: 'continue_with',
      logo_alignment: 'left',
      width: Math.min(Math.round(mount.getBoundingClientRect().width), 400),
    });
  }, [clientId, scriptReady, challengeReady, disabled, isProcessing]);

  const showPlaceholder =
    !clientId || !scriptReady || !challengeReady || disabled || isProcessing || scriptFailed || challengeFailed;

  return (
    <div className="google-sign-in" aria-busy={isProcessing}>
      {clientId && (
        <Script
          id="google-identity-services"
          src="https://accounts.google.com/gsi/client"
          strategy="afterInteractive"
          onReady={() => setScriptReady(true)}
          onError={() => setScriptFailed(true)}
        />
      )}

      {showPlaceholder ? (
        <button
          className="google-sign-in-placeholder"
          disabled
          type="button"
        >
          <span className="google-mark" aria-hidden="true">G</span>
          {isProcessing
            ? 'Signing in with Google…'
            : scriptFailed
            ? 'Google sign-in unavailable'
            : challengeFailed
            ? 'Google sign-in unavailable'
            : 'Continue with Google'}
        </button>
      ) : (
        <div className="google-sign-in-widget" ref={buttonRef} />
      )}

      {!clientId && (
        <p className="google-sign-in-note" role="status">
          Google sign-in is not configured yet. Add a Google OAuth Web client ID to the local environment to enable it.
        </p>
      )}
      {scriptFailed && clientId && (
        <p className="google-sign-in-note" role="status">
          Google sign-in could not load. Check your connection and try again.
        </p>
      )}
      {challengeFailed && clientId && !scriptFailed && (
        <div className="google-sign-in-note" role="status">
          <p>{challengeError || 'Google sign-in could not start. Please try again.'}</p>
          <button type="button" disabled={disabled || isProcessing} onClick={() => {
            initializedRef.current = false;
            setChallengeReady(false);
            setChallengeFailed(false);
            setRetryAttempt((attempt) => attempt + 1);
          }}>Retry Google sign-in</button>
        </div>
      )}
    </div>
  );
}
