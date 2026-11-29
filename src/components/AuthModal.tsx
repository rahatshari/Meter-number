import React, { useState, useEffect } from 'react';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGoogleLogin: () => Promise<void>;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onGoogleLogin,
}) => {
  const [isLoading, setIsLoading] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setErrorText(null);
      setIsLoading(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleGoogleClick = async () => {
    setIsLoading(true);
    setErrorText(null);
    try {
      await onGoogleLogin();
      onClose();
    } catch (err: any) {
      const errCode = err?.code || '';
      if (
        errCode === 'auth/popup-closed-by-user' ||
        errCode === 'auth/cancelled-popup-request'
      ) {
        setIsLoading(false);
        return;
      }
      setErrorText(
        'Google লগইন সম্পন্ন হয়নি। ইন্টারনেট সংযোগ চেক করে আবার চেষ্টা করুন।'
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="md3-overlay" onClick={onClose}>
      <div
        className="md3-sheet"
        style={{ maxWidth: '400px' }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
      >
        <div className="md3-drag-handle" />

        <div style={{ textAlign: 'center', marginBottom: '18px' }}>
          <div
            style={{
              width: '54px',
              height: '54px',
              borderRadius: '16px',
              backgroundColor: '#FFFFFF',
              border: '1.5px solid var(--md-sys-color-outline-variant)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: '10px',
              boxShadow: 'var(--md-elevation-1)',
            }}
          >
            <img
              src="./icon.png"
              alt="বিদ্যুৎ বিল"
              style={{ width: '42px', height: '42px', objectFit: 'contain' }}
            />
          </div>

          <h3
            id="auth-modal-title"
            style={{
              margin: 0,
              fontSize: '18.5px',
              fontWeight: 700,
              color: 'var(--md-sys-color-on-surface)',
            }}
          >
            Google দিয়ে লগইন করুন
          </h3>
          <p
            style={{
              margin: '6px 0 0',
              fontSize: '12.5px',
              color: 'var(--md-sys-color-on-surface-variant)',
              lineHeight: 1.45,
            }}
          >
            আপনার Google অ্যাকাউন্ট সংযুক্ত করলে সকল গ্রাহকের তথ্য স্বয়ংক্রিয়ভাবে ক্লাউডে সুরক্ষিত থাকবে।
          </p>
        </div>

        {errorText && (
          <div
            style={{
              padding: '10px 12px',
              borderRadius: '10px',
              backgroundColor: 'var(--md-sys-color-error-container)',
              color: 'var(--md-sys-color-on-error-container)',
              border: '1px solid var(--md-sys-color-error)',
              fontSize: '12px',
              lineHeight: 1.45,
              marginBottom: '14px',
            }}
          >
            {errorText}
          </div>
        )}

        <button
          type="button"
          disabled={isLoading}
          onClick={handleGoogleClick}
          style={{
            width: '100%',
            height: '48px',
            borderRadius: '12px',
            border: '1.5px solid var(--md-sys-color-outline)',
            backgroundColor: 'var(--md-sys-color-surface)',
            color: 'var(--md-sys-color-on-surface)',
            fontSize: '14px',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '10px',
            cursor: isLoading ? 'wait' : 'pointer',
            boxShadow: 'var(--md-elevation-1)',
            marginBottom: '10px',
          }}
        >
          <svg width="20" height="20" viewBox="0 0 24 24">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
            />
          </svg>
          <span>{isLoading ? 'অপেক্ষা করুন...' : 'Google দিয়ে লগইন করুন'}</span>
        </button>

        <button
          type="button"
          className="md3-btn-outlined"
          style={{
            width: '100%',
            borderColor: 'transparent',
            color: 'var(--md-sys-color-on-surface-variant)',
          }}
          onClick={onClose}
        >
          বন্ধ করুন
        </button>
      </div>
    </div>
  );
};
