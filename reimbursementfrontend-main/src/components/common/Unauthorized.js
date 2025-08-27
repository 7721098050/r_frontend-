import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, LogIn } from 'lucide-react';
import { useDispatch } from 'react-redux';
import { clearAuth } from '../../store/authSlice';

const Unauthorized = () => {
    const navigate = useNavigate();
    const dispatch = useDispatch();

    const handleLogin = () => {
        // Clear authentication state and navigate to the login page
        dispatch(clearAuth());
        navigate('/login');
    };

    return (
        <div className="unauthorized-container">
            <style>
                {`
                    /* Unauthorized.css */
                    @import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700;800&display=swap');

                    .unauthorized-container {
                        max-height: 100vh;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        // background-color: #f3f4f6;
                        padding: 1.5rem;
                        font-family: 'Poppins', sans-serif;
                    }

                    .unauthorized-card {
                        max-width: 28rem;
                        width: 100%;
                        padding: 3rem;
                        background-color: #ffffff;
                        border-radius: 1.5rem;
                        box-shadow: 0 10px 30px rgba(0, 0, 0, 0.1);
                        border: 1px solid #e5e7eb;
                        text-align: center;
                        animation: fadeIn 0.8s ease-in-out;
                    }

                    .unauthorized-icon-wrapper {
                        margin-bottom: 2rem;
                        display: inline-block;
                        position: relative;
                        padding: 1.5rem;
                        background-color: #fcebeb;
                        border-radius: 9999px;
                        transform-origin: center;
                        transition: all 0.5s cubic-bezier(0.25, 0.46, 0.45, 0.94);
                    }

                    .unauthorized-icon-wrapper:hover {
                        transform: rotate(15deg) scale(1.05);
                    }

                    .unauthorized-icon-wrapper svg {
                        color: #dc2626;
                        width: 4.5rem;
                        height: 4.5rem;
                    }

                    .unauthorized-icon-badge {
                        position: absolute;
                        top: 0;
                        right: 0;
                        width: 1.75rem;
                        height: 1.75rem;
                        background-color: #ef4444;
                        border-radius: 9999px;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        margin-top: -0.5rem;
                        margin-right: -0.5rem;
                        font-size: 1rem;
                        font-weight: 800;
                        color: #ffffff;
                        box-shadow: 0 2px 8px rgba(239, 68, 68, 0.4);
                    }

                    .unauthorized-title {
                        font-size: 2.5rem;
                        font-weight: 800;
                        color: #1f2937;
                        margin-bottom: 1rem;
                        font-family: 'Poppins', sans-serif;
                    }

                    .unauthorized-message {
                        font-size: 1.125rem;
                        color: #4b5563;
                        line-height: 1.6;
                        margin-bottom: 0.5rem;
                        font-family: 'Poppins', sans-serif;
                    }

                    .unauthorized-subtext {
                        font-size: 0.875rem;
                        color: #6b7280;
                        margin-bottom: 2.5rem;
                        font-family: 'Poppins', sans-serif;
                    }

                    .unauthorized-login-btn {
                        width: 100%;
                        display: inline-flex;
                        align-items: center;
                        justify-content: center;
                        padding: 1rem 2.5rem;
                        font-size: 1.125rem;
                        font-weight: 700;
                        color: #ffffff;
                        background-color: #dc2626;
                        border: none;
                        border-radius: 0.75rem;
                        cursor: pointer;
                        text-decoration: none;
                        transition: all 0.3s ease;
                        box-shadow: 0 4px 12px rgba(239, 68, 68, 0.4);
                        gap: 0.75rem;
                        font-family: 'Poppins', sans-serif;
                    }

                    .unauthorized-login-btn:hover {
                        background-color: #b91c1c;
                        transform: translateY(-2px) scale(1.02);
                        box-shadow: 0 6px 20px rgba(239, 68, 68, 0.5);
                    }

                    .unauthorized-login-btn:focus {
                        outline: none;
                        box-shadow: 0 0 0 4px rgba(239, 68, 68, 0.4);
                    }

                    @keyframes fadeIn {
                        from {
                            opacity: 0;
                            transform: translateY(-20px);
                        }
                        to {
                            opacity: 1;
                            transform: translateY(0);
                        }
                    }

                    @media (min-width: 640px) {
                        .unauthorized-login-btn {
                            width: auto;
                        }
                    }
                `}
            </style>
            <div className="unauthorized-card">
                <div className="unauthorized-icon-wrapper">
                    <Lock />
                    <div className="unauthorized-icon-badge">!</div>
                </div>

                <h1 className="unauthorized-title">
                    Access Denied
                </h1>

                <p className="unauthorized-message">
                    It seems you don't have the necessary permissions or your session has expired.
                </p>

                <p className="unauthorized-subtext">
                    Please log in again to securely access this part of the application.
                </p>
                
                <button
                    onClick={handleLogin}
                    className="unauthorized-login-btn"
                >
                    <LogIn size={20} />
                    <span>Go to Login</span>
                </button>
            </div>
        </div>
    );
};

export default Unauthorized;
