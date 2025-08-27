import { createSlice } from "@reduxjs/toolkit";
import { saveSecure, clearSecureData } from '../utils/secureStorage';

const authSlice = createSlice({
  name: "auth",
  initialState: {
    user: null,
    token: null,
    isAuthenticated: false,
    isLoading: true, // New loading state to handle asynchronous rehydration
  },
  reducers: {
    setAuth: (state, action) => {
      // Set user and token from payload
      state.user = action.payload.user;
      state.token = action.payload.token;
      state.isAuthenticated = !!action.payload.token;

      // Persist to secure storage
      saveSecure("user", state.user);
      saveSecure("token", state.token);
    },
    clearAuth: (state) => {
      // Clear all auth data from state and secure storage
      state.user = null;
      state.token = null;
      state.isAuthenticated = false;
      clearSecureData(); // Clear data from IndexedDB
    },
    setLoading: (state, action) => {
      // Set loading state for asynchronous operations
      state.isLoading = action.payload;
    },
  },
});

export const { setAuth, clearAuth, setLoading } = authSlice.actions;
export default authSlice.reducer;