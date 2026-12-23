import React, { useState } from 'react';
import { API_BASE_URL } from '../config/api';

const UserSettings = ({ user, onClose, onError, onSuccess }) => {
  const [mode, setMode] = useState('profile'); // 'profile' or 'password'
  const [name, setName] = useState(user?.name || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  const handleUpdateProfile = async (event) => {
    event.preventDefault();
    setLoading(true);
    setSuccessMessage('');
    onError('');

    try {
      const response = await fetch(`${API_BASE_URL}/auth/profile`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name })
      });
      const data = await response.json();
      if (!data.success) throw new Error(data.error || 'Failed to update profile');
      setSuccessMessage('Name updated successfully');
      onSuccess(data.user);
      setTimeout(() => {
        setSuccessMessage('');
      }, 3000);
    } catch (error) {
      onError(error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleChangePassword = async (event) => {
    event.preventDefault();
    setLoading(true);
    setSuccessMessage('');
    onError('');

    if (newPassword !== confirmPassword) {
      onError('New passwords do not match');
      setLoading(false);
      return;
    }

    if (newPassword.length < 10) {
      onError('Password must be at least 10 characters');
      setLoading(false);
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/auth/profile`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword,
          newPassword
        })
      });
      const data = await response.json();
      if (!data.success) throw new Error(data.error || 'Failed to change password');
      setSuccessMessage('Password changed successfully');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => {
        setSuccessMessage('');
      }, 3000);
    } catch (error) {
      onError(error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="settings-modal-overlay" onClick={onClose}>
      <div className="settings-modal card" onClick={(e) => e.stopPropagation()}>
        <div className="settings-header">
          <h2>Account Settings</h2>
          <button className="close-button" onClick={onClose} aria-label="Close settings">×</button>
        </div>

        <div className="settings-tabs">
          <button
            className={mode === 'profile' ? 'is-active' : ''}
            onClick={() => {
              setMode('profile');
              setSuccessMessage('');
            }}
          >
            Profile
          </button>
          <button
            className={mode === 'password' ? 'is-active' : ''}
            onClick={() => {
              setMode('password');
              setSuccessMessage('');
            }}
          >
            Change Password
          </button>
        </div>

        {successMessage && (
          <div className="success-message">
            <span>✓ {successMessage}</span>
          </div>
        )}

        {mode === 'profile' ? (
          <form onSubmit={handleUpdateProfile} className="settings-form">
            <div className="form-field">
              <label htmlFor="settings-name">Full Name</label>
              <input
                id="settings-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your full name"
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="settings-email">Email</label>
              <input
                id="settings-email"
                type="email"
                value={user?.email || ''}
                disabled
                className="disabled-field"
              />
              <small>Email cannot be changed</small>
            </div>

            <button className="btn btn-primary" disabled={loading || name === user?.name}>
              {loading ? 'Updating…' : 'Update Profile'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleChangePassword} className="settings-form">
            <div className="form-field">
              <label htmlFor="current-password">Current Password</label>
              <input
                id="current-password"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter your current password"
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="new-password">New Password</label>
              <input
                id="new-password"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 10 characters"
                minLength="10"
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="confirm-password">Confirm New Password</label>
              <input
                id="confirm-password"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm your new password"
                minLength="10"
                required
              />
            </div>

            <button className="btn btn-primary" disabled={loading || !currentPassword || !newPassword || !confirmPassword}>
              {loading ? 'Changing…' : 'Change Password'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export default UserSettings;
