import React, { useState, useRef, useEffect } from 'react';
import { Bell, Settings, LogOut, User, Menu } from 'lucide-react';
import { BsCaretDownFill } from 'react-icons/bs';
import { useSelector, useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom'; // Import useNavigate for navigation
import { clearAuth } from '../../store/authSlice'; // Import the clearAuth action
import '../styles/Navbar.css';

const Navbar = ({ toggleCollapse, collapsed }) => {
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const dropdownRef = useRef(null);
    const navigate = useNavigate(); // Get the navigate function

    // Get user from Redux state instead of local state or sessionStorage
    const user = useSelector(state => state.auth.user);
    const dispatch = useDispatch();

    const toggleDropdown = () => setDropdownOpen(!dropdownOpen);

    const handleLogout = () => {
        // Dispatch the clearAuth action to log out the user
        dispatch(clearAuth());
        // After clearing the authentication, navigate directly to the login page.
        // This prevents the application from hitting the PrivateRoute logic and
        // redirecting to the "unauthorized" page first.
        navigate('/login');
    };

    useEffect(() => {
        const handleClickOutside = (e) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
                setDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Do not render the Navbar until the user object is available from Redux
    if (!user) {
        return null;
    }

    return (
        <div className="navbar">
            <div className="navbar-left">
                <button className="menu-toggle" onClick={toggleCollapse}>
                    <Menu size={24} />
                </button>
                <span className="brand-logo-large-screen">
                    Reimburse<span className="highlight">Pro</span>
                </span>
            </div>

            <div className="navbar-center-small-screen">
                <span className="brand-logo">
                    Reimburse<span className="highlight">Pro</span>
                </span>
            </div>

            <div className="navbar-right">
                <div className="user-dropdown-wrapper" ref={dropdownRef}>
                    <div className="user-profile" onClick={toggleDropdown}>
                        <div className="user-avatar">
                            {user.avatar ? (
                                <img src={user.avatar} alt="User Avatar" />
                            ) : (
                                <User size={20} />
                            )}
                        </div>
                        <div className="user-info">
                            <span className="user-name">{user.name}</span>
                            <span className="user-role">{user.role}</span>
                        </div>
                        <BsCaretDownFill
                            size={16}
                            className={`dropdown-arrow ${dropdownOpen ? 'rotated' : ''}`}
                        />
                    </div>

                    {dropdownOpen && (
                        <div className={`dropdown-menu ${dropdownOpen ? 'show' : ''}`}>
                            <div className="dropdown-header">
                                <div className="user-details">
                                    <strong>{user.name}</strong>
                                    <div className="user-meta">
                                        <span>{user.email}</span>
                                    </div>
                                </div>
                            </div>
                            <div className="dropdown-item logout" onClick={handleLogout}>
                                <LogOut size={16} />
                                <span>Logout</span>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default Navbar;
