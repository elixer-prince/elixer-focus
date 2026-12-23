import { useLocation, useNavigate } from "react-router";

const SettingsLink = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const handleClick = (event: React.MouseEvent) => {
    event.preventDefault();

    navigate("/settings/timer", {
      state: {
        backgroundLocation: location.pathname + location.search + location.hash,
        settingsModalDepth: 1,
      },
    });
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className="link link-hover inline-flex min-h-11 items-center text-sm font-medium"
      aria-label="Settings"
    >
      Settings
    </button>
  );
};

export default SettingsLink;
