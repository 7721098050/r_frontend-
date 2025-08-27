import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import '../styles/global.css';
import axios from 'axios';
import { ToastContainer, toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import CryptoJS from 'crypto-js';
import { jwtDecode } from 'jwt-decode';

import { saveSecure } from '../../utils/secureStorage';
import { useDispatch } from 'react-redux';
import { setAuth } from '../../store/authSlice';
import { Mail, Lock, Eye, EyeOff, LogIn } from 'lucide-react';

const Login = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setError('');
  };

 

  const handleLogin = async () => {
    if (!form.email || !form.password) {
      setError('Please enter both email and password.');
      return;
    }

    setLoading(true);

    try {
      const hashedInputPassword = CryptoJS.SHA256(form.password).toString();

      // Note: The backend code you provided uses a plaintext password check, which is insecure.
      // This front-end code will send the SHA256 hash as per your original file, but please be aware of this backend vulnerability.
      const loginRes = await axios.post('/api/auth/login', {
        grant_type: 'password', // Add the grant_type as per your backend code
        email: form.email,
        password: hashedInputPassword,
      });

      const { token } = loginRes.data;

      if (!token) {
        setError('Login failed. No token received.');
        setLoading(false);
        return;
      }

      const decodedUser = jwtDecode(token);

      if (!decodedUser || !decodedUser.roles) {
        setError('Invalid token or user data not found.');
        setLoading(false);
        return;
      }

      // Check if the user is active before proceeding
      // The backend now handles this, but it's good practice to keep the check for a quick client-side message.
      if (decodedUser.is_active === false) {
        setError('Your account is inactive. Please contact your administrator.');
        setLoading(false);
        return;
      }

      const userRole = decodedUser.roles.toLowerCase();

      let tenantId = null;
      let tableConfigExists = false;

      if (userRole === 'super_admin') {
        tableConfigExists = true;
      } else {
        tenantId = decodedUser.tenant_id;
      }

      const userData = {
        name: decodedUser.user_name || '',
        user_id: decodedUser.user_id,
        email: decodedUser.email,
        role: userRole,
        tenantId: tenantId,
        token: token,
      };

      dispatch(setAuth({ user: userData, token }));

      toast.success('Login successful!', {
        position: 'top-center',
        autoClose: 2000,
        onClose: () => {
          if (userData.role === 'super_admin' || userData.TableConfigExists) {
            navigate('/dashboard');
          } else if (userData.role === 'tenant_admin') {
            navigate('/configure');
          } else {
            toast.warn(
              '🚫 Login Successful, but process not configured. Please contact your Manager.',
              { position: 'top-center', autoClose: 4000 }
            );
            navigate('/dashboard');
          }
        },
      });
    } catch (err) {
      console.error('Login error:', err);
      if (err.response && err.response.status === 401) {
        setError('Invalid email or password.');
      } else if (err.response && err.response.status === 403) {
        setError(err.response.data.error); // Display the specific inactive message from the backend
      } else {
        setError('Login failed. Please check your credentials and try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  // New function to handle the 'Enter' key press
  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      handleLogin();
    }
  };

  return (
    <div className="main-container">
      {/* Container for the whole layout */}
      <div className="login-card">
        {/* Left side: Illustration and Marketing Text */}
        <div className="marketing-section">
          <p className="marketing-text">
            Automate and optimize your reimbursement process with our powerful platform.
          </p>
          {/* SVG Illustration */}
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
              <path
                d="M100 220 L300 220 L300 240 L100 240 Z"
                fill="#C0C7CD"
                rx="10"
              />
              <path
                d="M100 220 L300 220 L300 240 L100 240 Z"
                fill="#C0C7CD"
                rx="10"
              />
              <path d="M100 220 L300 220 L300 240 L100 240 Z" fill="#C0C7CD" />
              <rect x="180" y="120" width="40" height="80" fill="#3B82F6" rx="5" />
              <circle cx="200" cy="120" r="10" fill="#2563EB" />
              <path
                d="M 210 120 Q 220 130 210 140 Q 200 150 190 140 Q 180 130 190 120"
                fill="#2563EB"
              />
              <rect x="185" y="140" width="30" height="50" fill="#3B82F6" rx="5" />
              <rect x="185" y="195" width="30" height="50" fill="#3B82F6" rx="5" />
              <path
                d="M 200 170 Q 210 180 200 190 Q 190 200 180 190 Q 170 180 180 170 Z"
                fill="#2563EB"
              />
              <path
                d="M 200 170 Q 210 180 200 190 Q 190 200 180 190 Q 170 180 180 170 Z"
                fill="#2563EB"
              />
              <path
                d="M 200 170 Q 210 180 200 190 Q 190 200 180 190 Q 170 180 180 170 Z"
                fill="#2563EB"
              />
              <path
                d="M 200 170 Q 210 180 200 190 Q 190 200 180 190 Q 170 180 180 170 Z"
                fill="#2563EB"
              />
              <path d="M 120 190 L 120 230 L 160 230 L 160 190 Z" fill="#2563EB" />
              <path d="M 240 190 L 240 230 L 280 230 L 280 190 Z" fill="#2563EB" />
              <path d="M 200 200 Q 210 210 200 220 Q 190 230 180 220 Q 170 210 180 200 Z" fill="#2563EB" />
              <path d="M 200 200 Q 210 210 200 220 Q 190 230 180 220 Q 170 210 180 200 Z" fill="#2563EB" />
              <path d="M 200 200 Q 210 210 200 220 Q 190 230 180 220 Q 170 210 180 200 Z" fill="#2563EB" />
              <path d="M 200 200 Q 210 210 200 220 Q 190 230 180 220 Q 170 210 180 200 Z" fill="#2563EB" />
            </svg>
          </div>
        </div>

        {/* Right side: Login Form */}
        <div className="form-section" onKeyDown={handleKeyDown}>
          <div className="form-container">
            <h2 className="form-title">ReimbursePro</h2>
            <p className="form-subtitle">
              Log in to access your dashboard and manage your reimbursement process.
            </p>

            {/* Email Field */}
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

            {/* Password Field */}
            <div className="input-group">
              <span className="input-icon">
                <Lock size={20} />
              </span>
              <input
                type={showPassword ? 'text' : 'password'}
                name="password"
                placeholder="Password"
                value={form.password}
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

            {error && <div className="error-message">{error}</div>}

            {/* Login Button */}
            <button
              onClick={handleLogin}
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
                  <LogIn size={20} className="btn-icon" /> Login
                </>
              )}
            </button>

            {/* Back to Home Link */}
            <div className="home-link-container">
              <p
                onClick={() => navigate('/forgetpassword')}
                className="home-link"
              >
                 Forget Password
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

      {/* External CSS styling */}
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

          @media (min-width: 1200px) {
            .login-card {
              max-width: 1200px;
            }
          }
        `}
      </style>
    </div>
  );
};

export default Login;