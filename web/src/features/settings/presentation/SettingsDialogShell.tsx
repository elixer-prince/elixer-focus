import SettingsLayout from "@/app/layout/Settings";
import SettingsDialog from "@/features/settings/presentation/SettingsDialog";
import { useLocation } from "react-router";

interface BackgroundState {
  backgroundLocation?: string;
  settingsModalDepth?: number;
}

const SettingsDialogShell = () => {
  const location = useLocation();
  const backgroundState = location.state as BackgroundState | undefined;
  const backgroundLocation = backgroundState?.backgroundLocation;

  if (backgroundLocation) {
    return (
      <SettingsDialog
        backgroundLocation={backgroundLocation}
        settingsModalDepth={backgroundState.settingsModalDepth ?? 1}
      />
    );
  }

  return <SettingsLayout />;
};

export default SettingsDialogShell;
