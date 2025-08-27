import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ToastContainer, toast } from 'react-toastify';
import CryptoJS from 'crypto-js';
import axios from 'axios';
import { Mail, Lock, LogIn, Eye, EyeOff } from 'lucide-react';

const ForgetPassword = () => {
  const navigate = useNavigate();

  // State to manage the current step of the process
  const [step, setStep] = useState(1);
  const [form, setForm] = useState({
    email: '',
    otp: '',
    newPassword: '',
    confirmPassword: '',
  });
  // State to store the reset token received after OTP validation
  const [resetToken, setResetToken] = useState(null);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  // Handle form input changes
  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setError('');
  };

  // Step 1: Handle sending OTP to the provided email address
  const handleSendOtp = async () => {
    if (!form.email) {
      setError('Please enter your email address.');
      return;
    }
    setLoading(true);
    setError('');

    try {
      const response = await axios.post('/api/auth/forgot-password', {
        email: form.email
      });

      toast.success(response.data.message || 'OTP has been sent to your email!', { position: 'top-center' });
      setStep(2);
    } catch (err) {
      console.error('Send OTP error:', err);
      const errorMessage = err.response?.data?.error || 'Failed to send OTP. Please try again.';
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  // Step 2: Handle OTP validation
  const handleValidateOtp = async () => {
    if (!form.otp) {
      setError('Please enter the OTP.');
      return;
    }
    setLoading(true);
    setError('');

    try {
      const response = await axios.post('/api/auth/verify-otp', {
        email: form.email,
        otp: form.otp
      });

      const token = response.data.reset_token;
      if (token) {
        setResetToken(token);
        toast.success('OTP validated successfully! You can now reset your password.', { position: 'top-center' });
        setStep(3);
      } else {
        setError('Failed to receive reset token. Please try again.');
      }
    } catch (err) {
      console.error('Validate OTP error:', err);
      const errorMessage = err.response?.data?.error || 'Invalid OTP. Please try again.';
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  // Step 3: Handle password reset
  const handleResetPassword = async () => {
    if (!form.newPassword || !form.confirmPassword) {
      setError('Please fill in both password fields.');
      return;
    }

    if (form.newPassword !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    if (!resetToken) {
        setError('Reset token is missing. Please restart the process.');
        return;
    }

    setLoading(true);
    setError('');

    try {
      const hashedNewPassword = CryptoJS.SHA256(form.newPassword).toString();
      
      const response = await axios.post('/api/auth/reset-password', {
        reset_token: resetToken,
        new_password: hashedNewPassword,
      });

      toast.success(response.data.message || 'Password has been reset successfully!', {
        position: 'top-center',
        autoClose: 2000,
        onClose: () => navigate('/login'),
      });
    } catch (err) {
      console.error('Reset password error:', err);
      const errorMessage = err.response?.data?.error || 'Failed to reset password. Please try again.';
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  // Handle 'Enter' key press to trigger the correct action based on the step
  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      if (step === 1) handleSendOtp();
      else if (step === 2) handleValidateOtp();
      else if (step === 3) handleResetPassword();
    }
  };

  // Render the appropriate form based on the current step
  const renderFormStep = () => {
    switch (step) {
      case 1:
        return (
          <>
            <div className="input-group">
              <span className="input-icon">
                <Mail size={20} />
              </span>
              <input
                type="email"
                name="email"
                placeholder="Email Address"
                value={form.email}
                onChange={handleChange}
                className="input-field"
              />
            </div>
            {error && <div className="error-message">{error}</div>}
            <button
              onClick={handleSendOtp}
              disabled={loading}
              className="login-btn"
            >
              {loading ? (
                <svg
                  className="loading-spinner"
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <circle
                    className="spinner-path"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  ></circle>
                  <path
                    className="spinner-fill"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  ></path>
                </svg>
              ) : (
                <>
                  Send OTP
                </>
              )}
            </button>
          </>
        );
      case 2:
        return (
          <>
            <div className="input-group">
              <span className="input-icon">
                <Lock size={20} />
              </span>
              <input
                type="text"
                name="otp"
                placeholder="Enter the OTP from your email"
                value={form.otp}
                onChange={handleChange}
                className="input-field"
              />
            </div>
            {error && <div className="error-message">{error}</div>}
            <button
              onClick={handleValidateOtp}
              disabled={loading}
              className="login-btn"
            >
              {loading ? (
                <svg
                  className="loading-spinner"
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <circle
                    className="spinner-path"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  ></circle>
                  <path
                    className="spinner-fill"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  ></path>
                </svg>
              ) : (
                <>
                  Validate OTP
                </>
              )}
            </button>
          </>
        );
      case 3:
        return (
          <>
            <div className="input-group">
              <span className="input-icon">
                <Lock size={20} />
              </span>
              <input
                type={showPassword ? 'text' : 'password'}
                name="newPassword"
                placeholder="New Password"
                value={form.newPassword}
                onChange={handleChange}
                className="input-field password-field"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="password-toggle-btn"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>
            <div className="input-group">
              <span className="input-icon">
                <Lock size={20} />
              </span>
              <input
                type={showPassword ? 'text' : 'password'}
                name="confirmPassword"
                placeholder="Confirm New Password"
                value={form.confirmPassword}
                onChange={handleChange}
                className="input-field password-field"
              />
            </div>
            {error && <div className="error-message">{error}</div>}
            <button
              onClick={handleResetPassword}
              disabled={loading}
              className="login-btn"
            >
              {loading ? (
                <svg
                  className="loading-spinner"
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <circle
                    className="spinner-path"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  ></circle>
                  <path
                    className="spinner-fill"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  ></path>
                </svg>
              ) : (
                <>
                  <LogIn size={20} className="btn-icon" /> Reset Password
                </>
              )}
            </button>
          </>
        );
      default:
        return null;
    }
  };

  return (
    <div className="main-container">
      {/* Container for the whole layout */}
      <div className="login-card">
        {/* Left side: Illustration and Marketing Text */}
        <div className="marketing-section">
          <p className="marketing-text">
            No worries! We can help you reset your password in a few simple steps.
          </p>
          <div className="svg-container">
            <svg
              className="svg-illustration"
              viewBox="0 0 400 300"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <rect x="50" y="80" width="300" height="180" rx="20" fill="#fff" />
              <rect x="70" y="100" width="260" height="140" rx="10" fill="#F3F4F6" />
              <rect x="90" y="120" width="220" height="10" rx="5" fill="#C0C7CD" />
              <rect x="90" y="140" width="100" height="10" rx="5" fill="#C0C7CD" />
              <rect x="220" y="140" width="90" height="10" rx="5" fill="#C0C7CD" />
              <rect x="90" y="160" width="220" height="10" rx="5" fill="#C0C7CD" />
              <circle cx="120" cy="190" r="10" fill="#5F9FFF" />
              <circle cx="160" cy="190" r="10" fill="#5F9FFF" />
              <rect x="200" y="185" width="100" height="10" rx="5" fill="#5F9FFF" />
              <path d="M100 220 L300 220 L300 240 L100 240 Z" fill="#C0C7CD" rx="10" />
              <path d="M100 220 L300 220 L300 240 L100 240 Z" fill="#C0C7CD" rx="10" />
              <path d="M100 220 L300 220 L300 240 L100 240 Z" fill="#C0C7CD" />
              <rect x="180" y="120" width="40" height="80" fill="#3B82F6" rx="5" />
              <circle cx="200" cy="120" r="10" fill="#2563EB" />
              <path d="M 210 120 Q 220 130 210 140 Q 200 150 190 140 Q 180 130 190 120" fill="#2563EB" />
              <rect x="185" y="140" width="30" height="50" fill="#3B82F6" rx="5" />
              <rect x="185" y="195" width="30" height="50" fill="#3B82F6" rx="5" />
              <path d="M 200 170 Q 210 180 200 190 Q 190 200 180 190 Q 170 180 180 170 Z" fill="#2563EB" />
              <path d="M 200 170 Q 210 180 200 190 Q 190 200 180 190 Q 170 180 180 170 Z" fill="#2563EB" />
              <path d="M 200 170 Q 210 180 200 190 Q 190 200 180 190 Q 170 180 180 170 Z" fill="#2563EB" />
              <path d="M 200 170 Q 210 180 200 190 Q 190 200 180 190 Q 170 180 180 170 Z" fill="#2563EB" />
              <path d="M 120 190 L 120 230 L 160 230 L 160 190 Z" fill="#2563EB" />
              <path d="M 240 190 L 240 230 L 280 230 L 280 190 Z" fill="#2563EB" />
              <path d="M 200 200 Q 210 210 200 220 Q 190 230 180 220 Q 170 210 180 200 Z" fill="#2563EB" />
              <path d="M 200 200 Q 210 210 200 220 Q 190 230 180 220 Q 170 210 180 200 Z" fill="#2563EB" />
              <path d="M 200 200 Q 210 210 200 220 Q 190 230 180 220 Q 170 210 180 200 Z" fill="#2563EB" />
              <path d="M 200 200 Q 210 210 200 220 Q 190 230 180 220 Q 170 210 180 200 Z" fill="#2563EB" />
            </svg>
          </div>
        </div>

        {/* Right side: Forgot Password Form */}
        <div className="form-section" onKeyDown={handleKeyDown}>
          <div className="form-container">
            <h2 className="form-title">Reset Password</h2>
            <p className="form-subtitle">
              {step === 1 && 'Enter your email to receive a password reset code.'}
              {step === 2 && 'Check your email for the OTP and enter it below.'}
              {step === 3 && 'Enter your new password.'}
            </p>
            {renderFormStep()}

            {/* Back to Login Link */}
            <div className="home-link-container">
              <p
                onClick={() => navigate('/login')}
                className="home-link"
              >
                 Back to Login
              </p>
            </div>
          </div>
        </div>
      </div>
      <ToastContainer
        position="top-center"
        autoClose={3000}
        hideProgressBar={false}
        newestOnTop={false}
        closeOnClick
        rtl={false}
        pauseOnFocusLoss
        draggable
        pauseOnHover
        theme="colored"
      />
      {/* Floating background shapes */}
      <div className="floating-shape shape1"></div>
      <div className="floating-shape shape2"></div>
      <div className="floating-shape shape3"></div>

      {/* External CSS styling and library includes */}
      <script src="https://cdnjs.cloudflare.com/ajax/libs/crypto-js/4.2.0/crypto-js.min.js"></script>
      <style>
        {`
          @import url('https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700&display=swap');
          @import url('https://cdnjs.cloudflare.com/ajax/libs/react-toastify/9.1.1/ReactToastify.css');

          * {
            box-sizing: border-box;
            margin: 0;
            padding: 0;
          }

          body {
            font-family: 'Poppins', sans-serif;
            margin: 0;
            padding: 0;
          }

          .main-container {
            font-family: 'Poppins', sans-serif;
            display: flex;
            align-items: center;
            justify-content: center;
            min-height: 100vh;
            background: linear-gradient(to top right, #286484ff, #5367a6ff);
            color: white;
            padding: 1rem;
            position: relative;
            overflow: hidden;
          }

          .login-card {
            position: relative;
            width: 100%;
            max-width: 1200px;
            height: auto;
            min-height: 500px;
            background: rgba(255, 255, 255, 0.95);
            border-radius: 24px;
            box-shadow: 0 25px 50px rgba(0, 0, 0, 0.15);
            overflow: hidden;
            display: flex;
            flex-direction: column;
            transition: all 0.3s ease;
            backdrop-filter: blur(10px);
          }

          @media (min-width: 768px) {
            .login-card {
              flex-direction: row;
              min-height: 600px;
            }
          }

          @media (min-width: 1024px) {
            .main-container {
              padding: 2rem;
            }
            .login-card {
              max-width: 1100px;
              min-height: 650px;
            }
          }

          .marketing-section {
            position: relative;
            flex: 1;
            background: linear-gradient(to top right, #008DDA, #4169E1);
            padding: 2rem;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            text-align: center;
            color: white;
            min-height: 300px;
          }

          @media (min-width: 768px) {
            .marketing-section {
              min-height: auto;
              padding: 3rem 2rem;
            }
          }

          .marketing-text {
            font-size: 1rem;
            max-width: 320px;
            margin-bottom: 2rem;
            line-height: 1.6;
            color: rgba(255, 255, 255, 0.95);
            font-weight: 400;
          }

          @media (min-width: 768px) {
            .marketing-text {
              font-size: 1.1rem;
              max-width: 380px;
            }
          }

          .svg-container {
            width: 100%;
            max-width: 280px;
            margin-top: 1rem;
          }

          @media (min-width: 768px) {
            .svg-container {
              max-width: 320px;
            }
          }

          .svg-illustration {
            width: 100%;
            height: auto;
            filter: drop-shadow(0 8px 16px rgba(0, 0, 0, 0.1));
            animation: pulse 4s infinite ease-in-out;
          }

          .form-section {
            flex: 1;
            padding: 2rem;
            display: flex;
            flex-direction: column;
            justify-content: center;
            background: white;
            min-height: 400px;
          }

          @media (min-width: 768px) {
            .form-section {
              padding: 3rem 2.5rem;
              min-height: auto;
            }
          }

          @media (min-width: 1024px) {
            .form-section {
              padding: 3rem 4rem;
            }
          }

          .form-container {
            width: 100%;
            max-width: 400px;
            margin: 0 auto;
          }

          .form-title {
            font-size: 2rem;
            font-weight: 700;
            color: #1f2937;
            margin-bottom: 0.5rem;
            text-align: center;
          }

          @media (min-width: 768px) {
            .form-title {
              font-size: 2.5rem;
              text-align: left;
            }
          }

          .form-subtitle {
            color: #6b7280;
            margin-bottom: 2rem;
            line-height: 1.5;
            text-align: center;
            font-size: 0.9rem;
          }

          @media (min-width: 768px) {
            .form-subtitle {
              text-align: left;
              font-size: 1rem;
            }
          }

          .input-group {
            position: relative;
            margin-bottom: 1.25rem;
            width: 100%;
          }

          .input-icon {
            position: absolute;
            left: 1rem;
            top: 50%;
            transform: translateY(-50%);
            color: #9ca3af;
            z-index: 1;
          }

          .input-field {
            width: 100%;
            padding: 0.875rem 1rem 0.875rem 3rem;
            border: 2px solid #e5e7eb;
            border-radius: 12px;
            outline: none;
            transition: all 0.3s ease;
            font-family: 'Poppins', sans-serif;
            font-size: 1rem;
            background: #fafafa;
            color: #1f2937;
          }

          .input-field:focus {
            border-color: #4facfe;
            box-shadow: 0 0 0 3px rgba(79, 172, 254, 0.1);
            background: white;
          }

          .input-field::placeholder {
            color: #9ca3af;
            font-weight: 400;
          }

          .password-toggle-btn {
            position: absolute;
            right: 1rem;
            top: 50%;
            transform: translateY(-50%);
            color: #9ca3af;
            cursor: pointer;
            transition: all 0.2s ease;
            background: none;
            border: none;
            padding: 0.25rem;
            display: flex;
            align-items: center;
            border-radius: 4px;
          }

          .password-toggle-btn:hover {
            color: #4facfe;
            background: rgba(79, 172, 254, 0.1);
          }

          .error-message {
            color: #ef4444;
            font-size: 0.875rem;
            text-align: center;
            margin-bottom: 1rem;
            font-weight: 500;
          }

          .login-btn {
            width: 100%;
            background: linear-gradient(to top right, #008DDA, #4169E1);
            color: white;
            font-weight: 600;
            padding: 0.875rem 1rem;
            border-radius: 12px;
            box-shadow: 0 8px 16px rgba(79, 172, 254, 0.3);
            transition: all 0.3s ease;
            display: flex;
            align-items: center;
            justify-content: center;
            border: none;
            cursor: pointer;
            font-family: 'Poppins', sans-serif;
            font-size: 1rem;
          }

          .login-btn:hover:not(:disabled) {
            transform: translateY(-2px);
            box-shadow: 0 12px 24px rgba(79, 172, 254, 0.4);
          }

          .login-btn:active:not(:disabled) {
            transform: translateY(0);
          }

          .login-btn:disabled {
            background: #9ca3af;
            cursor: not-allowed;
            box-shadow: none;
            transform: none;
          }

          .btn-icon {
            margin-right: 0.5rem;
          }

          .home-link-container {
            margin-top: 1.5rem;
            text-align: center;
          }

          .home-link {
            font-size: 0.875rem;
            color: #6b7280;
            transition: all 0.2s ease;
            cursor: pointer;
            font-weight: 500;
          }

          .home-link:hover {
            color: #4facfe;
          }

          /* Floating Shapes */
          .floating-shape {
            position: absolute;
            border-radius: 50%;
            background: rgba(255, 255, 255, 0.1);
            filter: blur(40px);
            animation: float 15s infinite ease-in-out;
          }

          .shape1 {
            width: 300px;
            height: 300px;
            top: -150px;
            left: -150px;
          }

          .shape2 {
            width: 200px;
            height: 200px;
            bottom: -100px;
            right: -100px;
            animation-delay: -5s;
          }

          .shape3 {
            width: 150px;
            height: 150px;
            top: 20%;
            right: 10%;
            animation-delay: -10s;
          }

          /* Keyframes */
          @keyframes pulse {
            0%, 100% {
              transform: scale(1);
              filter: drop-shadow(0 8px 16px rgba(0, 0, 0, 0.1));
            }
            50% {
              transform: scale(1.05);
              filter: drop-shadow(0 12px 24px rgba(0, 0, 0, 0.15));
            }
          }

          @keyframes float {
            0%, 100% {
              transform: translate(0, 0) rotate(0deg);
            }
            33% {
              transform: translate(20px, -20px) rotate(120deg);
            }
            66% {
              transform: translate(-10px, 10px) rotate(240deg);
            }
          }

          .loading-spinner {
            animation: spin 1s linear infinite;
            height: 1.25rem;
            width: 1.25rem;
          }

          .spinner-path {
            opacity: 0.25;
          }

          .spinner-fill {
            opacity: 0.75;
          }

          @keyframes spin {
            0% {
              transform: rotate(0deg);
            }
            100% {
              transform: rotate(360deg);
            }
          }

          /* Additional responsive adjustments */
          @media (max-width: 480px) {
            .main-container {
              padding: 0.5rem;
            }
            
            .form-section {
              padding: 1.5rem;
            }
            
            .marketing-section {
              padding: 1.5rem;
            }
            
            .form-title {
              font-size: 1.75rem;
            }
            
            .input-field {
              padding: 0.75rem 1rem 0.75rem 2.75rem;
            }
            
            .login-btn {
              padding: 0.75rem;
            }
          }
        `}
      </style>
    </div>
  );
};

export default ForgetPassword;
