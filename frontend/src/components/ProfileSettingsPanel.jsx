import { useState } from "react";
import { AlertCircle, CheckCircle2, Lock, Save } from "lucide-react";
import { useAuth } from "../context/useAuth";
import {
  changePasswordRequest,
  getAuthErrorMessage,
  updateProfileRequest,
} from "../services/authService";
import "./ProfileSettingsPanel.css";

function ProfileSettingsPanel() {
  const { user, refreshUser } = useAuth();
  const [fullName, setFullName] = useState(user?.fullName || "");
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState(null);

  const handleProfileSave = async (event) => {
    event.preventDefault();
    setProfileFeedback(null);
    const trimmed = fullName.trim();
    if (trimmed.length < 2) {
      setProfileFeedback({
        type: "error",
        message: "Full name must be at least 2 characters.",
      });
      return;
    }

    setProfileSaving(true);
    try {
      const result = await updateProfileRequest({ fullName: trimmed });
      if (refreshUser) {
        await refreshUser();
      }
      setProfileFeedback({
        type: "success",
        message: result.message || "Profile updated successfully.",
      });
    } catch (error) {
      setProfileFeedback({
        type: "error",
        message: getAuthErrorMessage(error, "Unable to update profile."),
      });
    } finally {
      setProfileSaving(false);
    }
  };

  const handlePasswordSave = async (event) => {
    event.preventDefault();
    setPasswordFeedback(null);

    if (!currentPassword) {
      setPasswordFeedback({
        type: "error",
        message: "Please enter your current password.",
      });
      return;
    }
    if (newPassword.length < 8) {
      setPasswordFeedback({
        type: "error",
        message: "New password must be at least 8 characters.",
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordFeedback({
        type: "error",
        message: "New password and confirmation do not match.",
      });
      return;
    }

    setPasswordSaving(true);
    try {
      const result = await changePasswordRequest({
        currentPassword,
        newPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordFeedback({
        type: "success",
        message: result.message || "Password changed successfully.",
      });
    } catch (error) {
      setPasswordFeedback({
        type: "error",
        message: getAuthErrorMessage(error, "Unable to change password."),
      });
    } finally {
      setPasswordSaving(false);
    }
  };

  return (
    <div className="profile-grid">
      <form className="profile-card" onSubmit={handleProfileSave}>
        <h3>Profile Information</h3>
        <p>Keep your EventSphere display name up to date.</p>

        <div className="profile-field">
          <label htmlFor="profile-fullname">Full Name</label>
          <input
            id="profile-fullname"
            type="text"
            className="profile-input"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
        </div>

        <div className="profile-field">
          <label htmlFor="profile-email">Email Address</label>
          <input
            id="profile-email"
            type="email"
            className="profile-input"
            value={user?.email || ""}
            disabled
          />
        </div>

        <div className="profile-field">
          <label htmlFor="profile-role">Account Role</label>
          <input
            id="profile-role"
            type="text"
            className="profile-input"
            value={user?.role || ""}
            disabled
          />
        </div>

        {profileFeedback && (
          <div
            className={`profile-alert profile-alert-${profileFeedback.type}`}
            role={profileFeedback.type === "error" ? "alert" : "status"}
          >
            {profileFeedback.type === "error" ? (
              <AlertCircle size={16} />
            ) : (
              <CheckCircle2 size={16} />
            )}
            <span>{profileFeedback.message}</span>
          </div>
        )}

        <button type="submit" className="profile-btn" disabled={profileSaving}>
          <Save size={15} />
          {profileSaving ? "Saving..." : "Save Profile"}
        </button>
      </form>

      <form className="profile-card" onSubmit={handlePasswordSave}>
        <h3>Change Password</h3>
        <p>Use a strong password of at least 8 characters.</p>

        <div className="profile-field">
          <label htmlFor="profile-current-pw">Current Password</label>
          <input
            id="profile-current-pw"
            type="password"
            autoComplete="current-password"
            className="profile-input"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
          />
        </div>

        <div className="profile-field">
          <label htmlFor="profile-new-pw">New Password</label>
          <input
            id="profile-new-pw"
            type="password"
            autoComplete="new-password"
            className="profile-input"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
        </div>

        <div className="profile-field">
          <label htmlFor="profile-confirm-pw">Confirm New Password</label>
          <input
            id="profile-confirm-pw"
            type="password"
            autoComplete="new-password"
            className="profile-input"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
        </div>

        {passwordFeedback && (
          <div
            className={`profile-alert profile-alert-${passwordFeedback.type}`}
            role={passwordFeedback.type === "error" ? "alert" : "status"}
          >
            {passwordFeedback.type === "error" ? (
              <AlertCircle size={16} />
            ) : (
              <CheckCircle2 size={16} />
            )}
            <span>{passwordFeedback.message}</span>
          </div>
        )}

        <button type="submit" className="profile-btn" disabled={passwordSaving}>
          <Lock size={15} />
          {passwordSaving ? "Updating..." : "Update Password"}
        </button>
      </form>
    </div>
  );
}

export default ProfileSettingsPanel;
