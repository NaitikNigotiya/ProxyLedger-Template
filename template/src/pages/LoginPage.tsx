import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Layers } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

export const LoginPage: React.FC = () => {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  
  const [error, setError] = useState<string | null>(null);
  const [isHovered, setIsHovered] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);

  const handleSignIn = async () => {
    setError(null);
    setIsSigningIn(true);
    try {
      await signIn();
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Failed to sign in with Google. Please try again.');
    } finally {
      setIsSigningIn(false);
    }
  };

  return (
    <div 
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '100vh',
        width: '100vw',
        backgroundColor: 'var(--background)',
        padding: '20px',
        boxSizing: 'border-box'
      }}
    >
      <div 
        className="card"
        style={{
          width: '100%',
          maxWidth: '400px',
          backgroundColor: 'var(--card, #ffffff)',
          borderRadius: 'var(--radius-lg)',
          boxShadow: 'var(--shadow-premium)',
          padding: '48px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          boxSizing: 'border-box',
          border: '1px solid var(--border)'
        }}
      >
        {/* Logo Section */}
        <div 
          style={{
            width: '36px',
            height: '36px',
            background: 'linear-gradient(135deg, #6C5CE7, #8C7CFF)',
            borderRadius: '10px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: '16px'
          }}
        >
          <Layers size={20} color="#ffffff" />
        </div>

        {/* App Title */}
        <h1 
          style={{
            fontSize: '28px',
            fontWeight: 700,
            background: 'linear-gradient(135deg, #6C5CE7, #8C7CFF)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            margin: '0 0 4px 0',
            lineHeight: 1.2
          }}
        >
          ProxyLedger
        </h1>

        {/* Subtitle */}
        <span 
          style={{
            fontSize: '13px',
            color: 'var(--text-secondary)',
            fontWeight: 500,
            letterSpacing: '0.02em',
            marginBottom: '0px'
          }}
        >
          Student Accountability
        </span>

        {/* Tagline */}
        <p 
          style={{
            fontSize: '15px',
            textAlign: 'center',
            color: 'var(--text-secondary)',
            marginTop: '24px',
            marginBottom: '32px',
            lineHeight: '1.5',
            fontWeight: 400
          }}
        >
          Track Every Proxy. Keep Every Friendship Accountable.
        </p>

        {/* Google Sign-In Button */}
        <button 
          onClick={handleSignIn}
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
          disabled={isSigningIn}
          style={{
            width: '100%',
            backgroundColor: '#ffffff',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-md)',
            padding: '12px 24px',
            fontSize: '14px',
            fontWeight: 600,
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '12px',
            cursor: 'pointer',
            boxShadow: isHovered ? 'var(--shadow-md)' : 'none',
            transition: 'var(--transition-fast)',
            color: '#111827',
            outline: 'none',
            boxSizing: 'border-box'
          }}
        >
          {/* Official Colors Google SVG Icon */}
          <svg width="18" height="18" viewBox="0 0 24 24">
            <path
              fill="#EA4335"
              d="M12 5.04c1.66 0 3.2.57 4.38 1.69l3.27-3.27C17.67 1.53 14.98 1 12 1 7.35 1 3.37 3.67 1.39 7.56l3.85 2.99c.9-2.7 3.42-4.51 6.76-4.51z"
            />
            <path
              fill="#4285F4"
              d="M23.49 12.27c0-.81-.07-1.59-.2-2.36H12v4.51h6.46c-.29 1.48-1.14 2.73-2.4 3.58l3.73 2.89c2.18-2.01 3.7-4.99 3.7-8.62z"
            />
            <path
              fill="#FBBC05"
              d="M5.24 14.55A7.14 7.14 0 0 1 4.5 12c0-.89.15-1.75.43-2.55L1.08 6.46A11.94 11.94 0 0 0 0 12c0 1.99.49 3.87 1.34 5.54l3.9-2.99z"
            />
            <path
              fill="#34A853"
              d="M12 23c3.24 0 5.97-1.07 7.96-2.91l-3.73-2.89c-1.04.7-2.37 1.12-4.23 1.12-3.34 0-5.86-1.81-6.76-4.51L1.39 16.8A11.94 11.94 0 0 0 12 23z"
            />
          </svg>
          <span>{isSigningIn ? 'Connecting...' : 'Sign In with Google'}</span>
        </button>

        {/* Inline Error Message */}
        {error && (
          <div 
            style={{
              marginTop: '20px',
              color: 'var(--danger)',
              backgroundColor: 'var(--danger-light)',
              border: '1px solid rgba(239, 68, 68, 0.2)',
              borderRadius: 'var(--radius-sm)',
              padding: '10px 14px',
              fontSize: '13px',
              width: '100%',
              textAlign: 'left',
              boxSizing: 'border-box',
              fontWeight: 500
            }}
          >
            {error}
          </div>
        )}
      </div>
    </div>
  );
};

export default LoginPage;
