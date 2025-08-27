import React, { useState, Suspense, lazy, useEffect } from 'react';
import {
    BrowserRouter as Router,
    Routes,
    Route,
    useLocation,
    Navigate
} from 'react-router-dom';
import PropTypes from 'prop-types';
import { useSelector, useDispatch } from 'react-redux';
import { jwtDecode } from 'jwt-decode';
import axios from 'axios';

import './App.css';

import Sidebar from './components/common/Sidebar';
import Navbar from './components/common/Navbar';
import Login from './components/Auth/Login';
import Signup from './components/Auth/Signup';
import LandingPage from './components/LandingPage';
import NotFound from './components/common/NotFound';
import Unauthorized from './components/common/Unauthorized';
import ForgotPassword from './components/Auth/ForgetPassword';

import { canUserView } from './permissions';
import { getStoredAuth, clearSecureData } from './utils/secureStorage';
import { setAuth, setLoading, clearAuth } from './store/authSlice';


const SkeletonLoader = ({ type = "default" }) => {
    const renderSkeleton = () => {
        switch (type) {
            case 'dashboard':
                return (
                    <div className="skeleton-dashboard">
                        <div className="skeleton-header">
                            <div className="skeleton-title"></div>
                            <div className="skeleton-subtitle"></div>
                        </div>
                        <div className="skeleton-stats">
                            {[...Array(4)].map((_, i) => (
                                <div key={i} className="skeleton-stat-card">
                                    <div className="skeleton-stat-number"></div>
                                    <div className="skeleton-stat-label"></div>
                                </div>
                            ))}
                        </div>
                        <div className="skeleton-charts">
                            <div className="skeleton-chart-large"></div>
                            <div className="skeleton-chart-small"></div>
                        </div>
                    </div>
                );

            case 'table':
                return (
                    <div className="skeleton-table">
                        <div className="skeleton-table-header">
                            <div className="skeleton-search"></div>
                            <div className="skeleton-button"></div>
                        </div>
                        <div className="skeleton-table-content">
                            {[...Array(8)].map((_, i) => (
                                <div key={i} className="skeleton-table-row">
                                    {[...Array(6)].map((_, j) => (
                                        <div key={j} className="skeleton-table-cell"></div>
                                    ))}
                                </div>
                            ))}
                        </div>
                    </div>
                );

            case 'form':
                return (
                    <div className="skeleton-form">
                        <div className="skeleton-form-header">
                            <div className="skeleton-form-title"></div>
                            <div className="skeleton-form-subtitle"></div>
                        </div>
                        <div className="skeleton-form-content">
                            {[...Array(6)].map((_, i) => (
                                <div key={i} className="skeleton-form-field">
                                    <div className="skeleton-form-label"></div>
                                    <div className="skeleton-form-input"></div>
                                </div>
                            ))}
                            <div className="skeleton-form-buttons">
                                <div className="skeleton-button"></div>
                                <div className="skeleton-button"></div>
                            </div>
                        </div>
                    </div>
                );

            case 'editor':
                return (
                    <div className="skeleton-editor">
                        <div className="skeleton-editor-toolbar">
                            {[...Array(8)].map((_, i) => (
                                <div key={i} className="skeleton-editor-tool"></div>
                            ))}
                        </div>
                        <div className="skeleton-editor-content">
                            <div className="skeleton-editor-sidebar">
                                {[...Array(10)].map((_, i) => (
                                    <div key={i} className="skeleton-editor-item"></div>
                                ))}
                            </div>
                            <div className="skeleton-editor-main">
                                <div className="skeleton-editor-document"></div>
                            </div>
                        </div>
                    </div>
                );

            case 'reports':
                return (
                    <div className="skeleton-reports">
                        <div className="skeleton-reports-header">
                            <div className="skeleton-title"></div>
                            <div className="skeleton-filters">
                                {[...Array(3)].map((_, i) => (
                                    <div key={i} className="skeleton-filter"></div>
                                ))}
                            </div>
                        </div>
                        <div className="skeleton-reports-content">
                            <div className="skeleton-chart-grid">
                                {[...Array(4)].map((_, i) => (
                                    <div key={i} className="skeleton-chart-card"></div>
                                ))}
                            </div>
                        </div>
                    </div>
                );

            case 'upload-file':
                return (
                    <div className="skeleton-upload-file">
                        <div className="skeleton-header">
                            <div className="skeleton-title"></div>
                            <div className="skeleton-subtitle short"></div>
                        </div>
                        <div className="skeleton-upload-box">
                            <div className="skeleton-upload-icon"></div>
                            <div className="skeleton-text-line medium"></div>
                            <div className="skeleton-text-line short"></div>
                            <div className="skeleton-button medium"></div>
                        </div>
                    </div>
                );

            case 'config-table':
                return (
                    <div className="skeleton-config-table">
                        <div className="skeleton-config-tabs">
                            <div className="skeleton-tab active"></div>
                            <div className="skeleton-tab"></div>
                            <div className="skeleton-tab"></div>
                        </div>
                        <div className="skeleton-config-content">
                            <div className="skeleton-section-title"></div>
                            <div className="skeleton-table-content">
                                {[...Array(8)].map((_, i) => (
                                    <div key={i} className="skeleton-table-row">
                                        {[...Array(6)].map((_, j) => (
                                            <div key={j} className="skeleton-table-cell"></div>
                                        ))}
                                    </div>
                                ))}
                            </div>
                            <div className="skeleton-config-button-wrapper">
                                <div className="skeleton-button"></div>
                            </div>
                        </div>
                    </div>
                );

            default:
                return (
                    <div className="skeleton-default">
                        <div className="skeleton-header">
                            <div className="skeleton-title"></div>
                            <div className="skeleton-subtitle"></div>
                        </div>
                        <div className="skeleton-content">
                            {[...Array(5)].map((_, i) => (
                                <div key={i} className="skeleton-content-block">
                                    <div className="skeleton-line"></div>
                                    <div className="skeleton-line"></div>
                                    <div className="skeleton-line short"></div>
                                </div>
                            ))}
                        </div>
                    </div>
                );
        }
    };

    return (
        <div className="skeleton-wrapper">
            {renderSkeleton()}
        </div>
    );
};

const getSkeletonType = (pathname) => {
    const skeletonTypes = {
        '/dashboard': 'dashboard',
        '/invoice_queue': 'table',
        '/reconcile_queue': 'table',
        '/documents': 'table',
        '/final_queue': 'table',
        '/users': 'table',
        '/source': 'upload-file',
        '/configure': 'config-table',
        '/reports': 'reports',
        '/editor': 'editor',
        '/billing': 'form',
        '/parameters': 'table',
        '/masters': 'table',
        '/tenantreg': 'table',
        '/po_editor': 'editor',
    };

    if (pathname.startsWith('/editor/')) return 'editor';
    if (pathname.startsWith('/reconcile_queue/')) return 'editor';
    if (pathname.startsWith('/view-reimbursement/')) return 'form';
    if (pathname.startsWith('/po_editor/')) return 'editor';

    return skeletonTypes[pathname] || 'default';
};

const SuspenseWrapper = ({ children }) => {
    const location = useLocation();
    const skeletonType = getSkeletonType(location.pathname);

    return (
        <Suspense key={location.pathname} fallback={<SkeletonLoader type={skeletonType} />}>
            {children}
        </Suspense>
    );
};

const CustomPrivateRoute = ({ children }) => {
    const isAuthenticated = useSelector(state => state.auth.isAuthenticated);
    const isLoading = useSelector(state => state.auth.isLoading);
    const user = useSelector(state => state.auth.user);
    const location = useLocation();
    const dispatch = useDispatch();

    // If still loading auth state, don't render anything yet to avoid premature redirect
    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-screen w-full">
                <div className="text-gray-500 font-medium">
                    Loading...
                </div>
            </div>
        );
    }

    // Check if the user is authenticated and has user data
    // The token expiration check is now handled proactively in AppWrapper
    if (!isAuthenticated || !user) {
        return <Navigate to="/unauthorized" state={{ from: location }} replace />;
    }

    // Explicitly allow navigation to editor pages as they are part of a specific workflow.
    // This bypasses the role-based view permission check for these specific routes.
    const isEditorRoute = location.pathname.startsWith('/editor/') || location.pathname.startsWith('/po_editor/');
    if (!isEditorRoute) {
        // Redirect if user does not have permission for the route
        if (!canUserView(user.role, location.pathname)) {
            return <Navigate to="/dashboard" replace />;
        }
    }

    return children;
};


const AppWrapper = () => {
    const location = useLocation();
    const dispatch = useDispatch();
    const user = useSelector(state => state.auth.user);
    const isAuthenticated = useSelector(state => state.auth.isAuthenticated);
    // Get the loading state from Redux
    const isLoading = useSelector(state => state.auth.isLoading);

    const hideLayout = ['/', '/login', '/signup', '/forgetpassword', '/unauthorized'].includes(location.pathname);
    const [collapsed, setCollapsed] = useState(window.innerWidth < 1024);
    const toggleCollapse = () => setCollapsed(!collapsed);

    const IDLE_TIMEOUT = 15 * 60 * 1000; // 15 minutes in milliseconds
    let idleTimer = null;

    // Function to reset the idle timer
    const resetIdleTimer = () => {
        if (idleTimer) {
            clearTimeout(idleTimer);
        }
        // Set a new timer to log out the user after the timeout period
        idleTimer = setTimeout(() => {
            console.log("User has been idle for 15 minutes. Logging out.");
            dispatch(clearAuth()); // Dispatch Redux action to clear auth state
            clearSecureData(); // Also clear secure storage
        }, IDLE_TIMEOUT);
    };

    // Initial auth state check from secure storage
    useEffect(() => {
        const initAuth = async () => {
            dispatch(setLoading(true));
            try {
                const { user, token } = await getStoredAuth();
                if (user && token) {
                    dispatch(setAuth({ user, token }));
                }
            } catch (error) {
                console.error("Failed to retrieve stored auth, continuing without it:", error);
            } finally {
                dispatch(setLoading(false));
            }
        };
        initAuth();
    }, [dispatch]);

    // Effect for handling the idle timer
    useEffect(() => {
        // Start the timer only if the user is authenticated
        if (isAuthenticated) {
            resetIdleTimer();

            // Set up event listeners for user activity
            const handleActivity = () => {
                resetIdleTimer();
            };

            window.addEventListener('mousemove', handleActivity);
            window.addEventListener('mousedown', handleActivity);
            window.addEventListener('keydown', handleActivity);
            window.addEventListener('touchstart', handleActivity);

            // Cleanup function to remove event listeners and clear the timer
            return () => {
                if (idleTimer) {
                    clearTimeout(idleTimer);
                }
                window.removeEventListener('mousemove', handleActivity);
                window.removeEventListener('mousedown', handleActivity);
                window.removeEventListener('keydown', handleActivity);
                window.removeEventListener('touchstart', handleActivity);
            };
        }
        // The effect runs when isAuthenticated or dispatch changes
    }, [isAuthenticated, dispatch]);

    // Token refresh logic
    useEffect(() => {
        let refreshTimeout;

        const handleTokenRefresh = async () => {
            // console.log('Attempting to refresh access token...');
            try {
                // Make the API call to the backend refresh endpoint
                const res = await axios.post('/api/auth/login', {
                    grant_type: 'refresh_token',
                    refresh_token: user.token, // Assuming the current token is used as the refresh token
                });

                if (res.data.token) {
                    // console.log('Access token refreshed successfully.');
                    // Decode the new token and update auth state
                    const newDecodedUser = jwtDecode(res.data.token);
                    const newUserData = {
                        ...user,
                        token: res.data.token,
                        email: newDecodedUser.email,
                        role: newDecodedUser.roles,
                        user_id: newDecodedUser.user_id,
                        tenantId: newDecodedUser.tenant_id,
                    };
                    dispatch(setAuth({ user: newUserData, token: res.data.token }));
                } else {
                    throw new Error('No token received from refresh endpoint.');
                }
            } catch (err) {
                console.error('Failed to refresh token:', err);
                // On failure, clear authentication and let the PrivateRoute redirect
                dispatch(clearAuth());
                clearSecureData(); // Also clear from secure storage
            }
        };

        if (user && user.token) {
            try {
                const decodedToken = jwtDecode(user.token);
                const currentTime = Date.now() / 1000;
                const timeToExpire = decodedToken.exp - currentTime;

                // Refresh token if it expires in less than 1 minute (60 seconds)
                const refreshThreshold = 60; // 60 seconds

                if (timeToExpire > refreshThreshold) {
                    const delay = (timeToExpire - refreshThreshold) * 1000;
                    // console.log(`Scheduling token refresh in ${Math.round(delay / 1000)} seconds.`);
                    refreshTimeout = setTimeout(handleTokenRefresh, delay);
                } else if (timeToExpire > 0) {
                    // If it's already within the 60-second window but not expired, refresh immediately.
                    console.log('Token is about to expire, refreshing now...');
                    handleTokenRefresh();
                } else {
                    // Token is already expired, refresh immediately.
                    console.log('Token expired, refreshing now...');
                    handleTokenRefresh();
                }
            } catch (error) {
                console.error("Invalid token format, cannot schedule refresh:", error);
                dispatch(clearAuth());
                clearSecureData();
            }
        }

        return () => {
            if (refreshTimeout) {
                clearTimeout(refreshTimeout);
            }
        };
    }, [user, dispatch]);


    React.useEffect(() => {
        if (window.innerWidth <= 1024 && !collapsed) {
            document.body.classList.add('no-scroll');
        } else {
            document.body.classList.remove('no-scroll');
        }
    }, [collapsed]);

    // Lazy load all components using the standard React.lazy syntax
    const Dashboard = lazy(() => import('./components/Dashboard'));
    const ExtractionQueue = lazy(() => import('./components/Queues/ExtractionQueue'));
    const ReconQueue = lazy(() => import('./components/Queues/ReconQueue'));
    const Editor = lazy(() => import('./components/Editor_components/Editor'));
    const InProcess = lazy(() => import('./components/common/InProcess'));
    const UploadInvoice = lazy(() => import('./components/Upload/UploadInvoice'));
    const MatchInvoice = lazy(() => import('./components/View/MatchInvoice'));
    const InvoiceConfig = lazy(() => import('./components/Admin/InvoiceConfig'));
    const UserTable = lazy(() => import('./components/Admin/UserTable'));
    const FinalQueue = lazy(() => import('./components/Queues/FinalQueue'));
    const DocumentsQueue = lazy(() => import('./components/Queues/DocumentsQueue'));
    const Reports = lazy(() => import('./components/Reports/Reports'));
    const Parameters = lazy(() => import('./components/Admin/Parameters'));
    const Masters = lazy(() => import('./components/Admin/Masters'));
    const TenantRegistration = lazy(() => import('./components/Admin/TenantRegistration'));
    const POEditor = lazy(() => import('./components/Editor_components/POEditor'));

    // New components based on the updated menu structure
    const NewRequest = lazy(() => import('./components/Requests/NewRequest'));
    const AllRequests = lazy(() => import('./components/Requests/RequestList'));
    const ApproveRequests = lazy(() => import('./components/Requests/ApproveRequests'));
    const ErpIntegration = lazy(() => import('./components/Admin/ErpIntegration'));

    // Check if the app is loading, and if so, render a loading screen
    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-screen w-full">
                <div className="text-gray-500 font-medium">
                    Loading...
                </div>
            </div>
        );
    }

    return (
        <>
            {!hideLayout && <Navbar collapsed={collapsed} toggleCollapse={toggleCollapse} />}

            <div className={`app-body ${!hideLayout ? 'with-navbar' : ''}`}>
                {!hideLayout && (
                    <>
                        <Sidebar
                            collapsed={collapsed}
                            toggleCollapse={toggleCollapse}
                        />
                        <div
                            className={`sidebar-overlay ${!collapsed ? 'active' : ''}`}
                            onClick={toggleCollapse}
                        ></div>
                    </>
                )}
                <div className={`main-content ${hideLayout ? 'full-screen' : collapsed ? 'collapsed' : ''}`}>
                    <div className="content-area">
                        <Routes>
                            <Route path="/" element={<Login />} />
                            <Route path="/login" element={<Login />} />
                            <Route path="/signup" element={<Signup />} />
                            <Route path="/forgetpassword" element={<ForgotPassword />} />
                            <Route path="/unauthorized" element={<Unauthorized />} />

                            <Route path="/dashboard" element={
                                <CustomPrivateRoute>
                                    <SuspenseWrapper>
                                        <Dashboard />
                                    </SuspenseWrapper>
                                </CustomPrivateRoute>
                            } />

                            <Route path="/configure" element={
                                <CustomPrivateRoute>
                                    <SuspenseWrapper>
                                        <InvoiceConfig />
                                    </SuspenseWrapper>
                                </CustomPrivateRoute>
                            } />

                            <Route path="/users" element={
                                <CustomPrivateRoute>
                                    <SuspenseWrapper>
                                        <UserTable />
                                    </SuspenseWrapper>
                                </CustomPrivateRoute>
                            } />

                            <Route path="/parameters" element={
                                <CustomPrivateRoute>
                                    <SuspenseWrapper>
                                        <Parameters />
                                    </SuspenseWrapper>
                                </CustomPrivateRoute>
                            } />

                            <Route path="/masters" element={
                                <CustomPrivateRoute>
                                    <SuspenseWrapper>
                                        <Masters />
                                    </SuspenseWrapper>
                                </CustomPrivateRoute>
                            } />

                            <Route path="/tenantreg" element={
                                <CustomPrivateRoute>
                                    <SuspenseWrapper>
                                        <TenantRegistration />
                                    </SuspenseWrapper>
                                </CustomPrivateRoute>
                            } />

                            <Route path="/editor/:invoiceId" element={
                                <CustomPrivateRoute>
                                    <SuspenseWrapper>
                                        <Editor />
                                    </SuspenseWrapper>
                                </CustomPrivateRoute>
                            } />

                            <Route path="/invoice_queue" element={
                                <CustomPrivateRoute>
                                    <SuspenseWrapper>
                                        <ExtractionQueue mode="invoice_queue" />
                                    </SuspenseWrapper>
                                </CustomPrivateRoute>
                            } />

                            <Route path="/reconcile_queue" element={
                                <CustomPrivateRoute>
                                    <SuspenseWrapper>
                                        <ReconQueue />
                                    </SuspenseWrapper>
                                </CustomPrivateRoute>
                            } />

                            <Route path="/reconcile_queue/:invoiceId" element={
                                <CustomPrivateRoute>
                                    <SuspenseWrapper>
                                        <MatchInvoice />
                                    </SuspenseWrapper>
                                </CustomPrivateRoute>
                            } />

                            <Route path="/documents" element={
                                <CustomPrivateRoute>
                                    <SuspenseWrapper>
                                        <DocumentsQueue />
                                    </SuspenseWrapper>
                                </CustomPrivateRoute>
                            } />

                            <Route path="/source" element={
                                <CustomPrivateRoute>
                                    <SuspenseWrapper>
                                        <UploadInvoice />
                                    </SuspenseWrapper>
                                </CustomPrivateRoute>
                            } />

                            <Route path="/final_queue" element={
                                <CustomPrivateRoute>
                                    <SuspenseWrapper>
                                        <FinalQueue />
                                    </SuspenseWrapper>
                                </CustomPrivateRoute>
                            } />

                            <Route path="/billing" element={
                                <CustomPrivateRoute>
                                    <SuspenseWrapper>
                                        <InProcess />
                                    </SuspenseWrapper>
                                </CustomPrivateRoute>
                            } />

                            <Route path="/reports" element={
                                <CustomPrivateRoute>
                                    <SuspenseWrapper>
                                        <Reports />
                                    </SuspenseWrapper>
                                </CustomPrivateRoute>
                            } />

                            <Route path="/po_editor/:poId" element={
                                <CustomPrivateRoute>
                                    <SuspenseWrapper>
                                        <POEditor />
                                    </SuspenseWrapper>
                                </CustomPrivateRoute>
                            } />

                            {/* New routes based on the updated menu structure */}
                            <Route path="/new-request" element={
                                <CustomPrivateRoute>
                                    <SuspenseWrapper>
                                        <NewRequest />
                                    </SuspenseWrapper>
                                </CustomPrivateRoute>
                            } />

                            <Route path="/requests" element={
                                <CustomPrivateRoute>
                                    <SuspenseWrapper>
                                        <AllRequests />
                                    </SuspenseWrapper>
                                </CustomPrivateRoute>
                            } />

                            <Route path="/approve-requests" element={
                                <CustomPrivateRoute>
                                    <SuspenseWrapper>
                                        <ApproveRequests />
                                    </SuspenseWrapper>
                                </CustomPrivateRoute>
                            } />

                            <Route path="/erp-integration" element={
                                <CustomPrivateRoute>
                                    <SuspenseWrapper>
                                        <ErpIntegration />
                                    </SuspenseWrapper>
                                </CustomPrivateRoute>
                            } />

                            <Route path="*" element={<NotFound />} />
                        </Routes>
                    </div>
                </div>
            </div>
        </>
    );
};

const App = () => {
    return (
        <Router>
            <AppWrapper />
        </Router>
    );
};

SkeletonLoader.propTypes = {
    type: PropTypes.string,
};

SuspenseWrapper.propTypes = {
    children: PropTypes.node.isRequired,
};

CustomPrivateRoute.propTypes = {
    children: PropTypes.node.isRequired,
};

export default App;
