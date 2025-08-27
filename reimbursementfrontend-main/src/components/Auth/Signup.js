import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import '../styles/global.css';
import axios from 'axios';
import { ToastContainer, toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';

const Signup = () => {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    companyName: '',
    username: '', // Added username field
    email: '',
    contact: '',
    password: '',
  });
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setError(''); // Clear error on input change
  };

  // Client-side validation function
  const validateForm = () => {
    const { companyName, username, email, contact, password } = form;

    if (!companyName || !username || !email || !contact || !password) {
      toast.error('All fields are required.');
      return false;
    }

    // Email format validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      toast.error('Please enter a valid email address.');
      return false;
    }

    // Password strength validation
    // Minimum 8 characters, at least one uppercase letter, one lowercase letter, one number, and one special character
    const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+{}\[\]:;<>,.?~\\-]).{8,}$/;
    if (!passwordRegex.test(password)) {
      toast.error(
        'Password must be at least 8 characters long and include at least one uppercase letter, one lowercase letter, one number, and one special character.'
      );
      return false;
    }

    // Contact number validation (basic: digits only, adjust as needed for specific formats)
    const contactRegex = /^\d+$/;
    if (!contactRegex.test(contact)) {
      toast.error('Contact number must contain only digits.');
      return false;
    }

    return true;
  };

  const handleSignup = async () => {
    if (!validateForm()) {
      return; // Stop if client-side validation fails
    }

    const { companyName, username, email, contact, password } = form;

    setLoading(true);

    try {
      // --- New logic to check for duplicate company name BEFORE creating tenant ---
      try {
        const checkTenantRes = await axios.get(`/api/v1/tables/ap_tenants?tenant_name=${encodeURIComponent(companyName)}`);
        const existingTenants = checkTenantRes.data;

        if (Array.isArray(existingTenants) && existingTenants.length > 0) {
          toast.error('Company name already registered. Please choose a different name or login.');
          setLoading(false);
          return; // Stop signup if company name already exists
        } else if (typeof existingTenants === 'object' && existingTenants !== null && Object.keys(existingTenants).length > 0) {
          // Handle case where backend might return a single object if found
          toast.error('Company name already registered. Please choose a different name or login.');
          setLoading(false);
          return; // Stop signup if company name already exists
        }
      } catch (checkErr) {
        console.error('Error checking for existing tenant:', checkErr);
        // If the GET request itself fails (e.g., network error, backend issue),
        // we might still proceed, but it's good to log or show a warning.
        // For now, we'll let it proceed to the POST, which will likely fail
        // if the backend's unique constraint is active.
      }
      // --- End of new duplicate check logic ---

      let tenantId;

      // 1. Insert into ap_tenants
      const tenantRes = await axios.post('/api/v1/tables/ap_tenants', {
        tenant_name: companyName,
      });

      console.log('Tenant creation response:', tenantRes);

      // Attempt to get tenantId from the POST response data
      const postResponseData = typeof tenantRes.data === 'string' && tenantRes.data === ''
                               ? {}
                               : tenantRes.data;
      tenantId = postResponseData?.tenant_id || postResponseData?.id;

      console.log("Tenant ID from POST response:", tenantId);

      // If tenantId is still not found in the POST response, try to fetch it via GET
      if (!tenantId) {
        console.log("Tenant ID not found in POST response. Attempting to fetch via GET API...");
        try {
          // Assuming your backend supports fetching a tenant by name or a similar identifier
          const getTenantRes = await axios.get(`/api/v1/tables/ap_tenants?tenant_name=${encodeURIComponent(companyName)}`);
          console.log('Tenant GET response:', getTenantRes);

          const getResponseData = getTenantRes.data;

          if (Array.isArray(getResponseData) && getResponseData.length > 0) {
            tenantId = getResponseData[0]?.tenant_id || getResponseData[0]?.id;
          } else if (typeof getResponseData === 'object' && getResponseData !== null) {
            tenantId = getResponseData?.tenant_id || getResponseData?.id;
          }

          console.log("Tenant ID from GET response:", tenantId);

        } catch (getErr) {
          console.error('Error fetching tenant ID via GET:', getErr);
          toast.error('Tenant created, but failed to retrieve its ID via GET API. Please check backend GET endpoint.');
          setLoading(false); // Stop loading on error
          return; // Exit function
        }
      }

      if (!tenantId) {
        toast.error('Tenant created, but no ID could be retrieved from the server. Please check backend responses.');
        setLoading(false); // Stop loading on error
        return; // Exit function
      }

      // 2. Insert into ap_users
      const userRes = await axios.post('/api/v1/tables/ap_users', {
        company_name: companyName,
        email: email,
        contact: contact,
        user_password: password, // Consider hashing this on the backend!
        user_role: 'tenant_admin', // Explicitly setting role to 'tenant_admin'
        tenant_id: tenantId,
        user_name: username, // Sending the new username field
      });

      const userData = userRes.data;

      // After signup, the configuration is not yet set for this new tenant
      sessionStorage.setItem(
        'user',
        JSON.stringify({
          id: userData.id,
          companyName: userData.company_name,
          email: userData.email,
          role: userData.user_role,
          tenantId: tenantId,
          TableConfigExists: false, // New tenant, so config does not exist yet
        })
      );

      toast.success('Signup successful! Please login.', { // Changed message
        position: 'top-center',
        autoClose: 2000,
        onClose: () => navigate('/login'), // Redirect to login page
      });
    } catch (err) {
      console.error('Signup error:', err);
      let errorMessage = 'Signup failed. Please try again later.'; // Default generic message

      if (err.response?.data?.error) {
        // If backend provides a specific error message in 'error' field
        errorMessage = err.response.data.error;
      } else if (err.response?.status === 400) {
        // If it's a 400 Bad Request and no specific error message from backend,
        // provide a more user-friendly message for common 400 causes.
        errorMessage = 'Invalid data provided. Please check your input and try again. (e.g., email might already be registered)';
      } else if (err.message && err.message !== 'Request failed with status code 400') {
        // Fallback to Axios error message, but exclude the generic 400 message
        errorMessage = err.message;
      }

      toast.error(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-card">
        <h2 className="auth-title">Signup</h2>

        <div className="auth-field">
          <i className="fas fa-building"></i>
          <input
            type="text"
            name="companyName"
            placeholder="Company Name"
            value={form.companyName}
            onChange={handleChange}
          />
        </div>

        <div className="auth-field">
          <i className="fas fa-user"></i> {/* Added icon for username */}
          <input
            type="text"
            name="username"
            placeholder="Your Name"
            value={form.username}
            onChange={handleChange}
          />
        </div>

        <div className="auth-field">
          <i className="fas fa-envelope"></i>
          <input
            type="email"
            name="email"
            placeholder="Email"
            value={form.email}
            onChange={handleChange}
          />
        </div>

        <div className="auth-field">
          <i className="fas fa-phone"></i>
          <input
            type="text"
            name="contact"
            placeholder="Contact Number"
            value={form.contact}
            onChange={handleChange}
          />
        </div>

        <div className="auth-field">
          <i className="fas fa-lock"></i>
          <input
            type={showPassword ? 'text' : 'password'}
            name="password"
            placeholder="Password"
            value={form.password}
            onChange={handleChange}
          />
          <span
            className="password-toggle-text"
            onClick={() => setShowPassword(!showPassword)}
          >
            {showPassword ? 'Hide' : 'Show'}
          </span>
        </div>

        <button onClick={handleSignup} disabled={loading}>
          {loading ? <div className="loader"></div> : 'Signup'}
        </button>

        <div className="auth-link">
          <p onClick={() => navigate('/login')}>
            Already have an account? Login
          </p>
          <p onClick={() => navigate('/')}>← Back to Home</p>
        </div>
      </div>

      <div className="floating-shape shape1"></div>
      <div className="floating-shape shape2"></div>
      <div className="floating-shape shape3"></div>

      <ToastContainer />
    </div>
  );
};

export default Signup;
