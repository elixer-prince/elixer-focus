import { useSettingsMobileNavigationStore } from "@/features/ui/navigation/Sidebar/Settings/stores/settings-mobile-navigation-store";
import { act } from "@testing-library/react";

describe("Settings mobile navigation store", () => {
  describe("toggle", () => {
    it("closes an open drawer", () => {
      const toggle = useSettingsMobileNavigationStore.getState().toggle;
      useSettingsMobileNavigationStore.setState({ isOpen: true });

      act(() => toggle());

      expect(useSettingsMobileNavigationStore.getState().isOpen).toBe(false);
    });

    it("opens a closed drawer", () => {
      const toggle = useSettingsMobileNavigationStore.getState().toggle;
      useSettingsMobileNavigationStore.setState({ isOpen: false });

      act(() => toggle());

      expect(useSettingsMobileNavigationStore.getState().isOpen).toBe(true);
    });
  });

  it("opens the drawer", () => {
    const open = useSettingsMobileNavigationStore.getState().open;

    act(() => open());

    expect(useSettingsMobileNavigationStore.getState().isOpen).toBe(true);
  });

  it("closes the drawer", () => {
    const close = useSettingsMobileNavigationStore.getState().close;
    useSettingsMobileNavigationStore.setState({ isOpen: true });

    act(() => close());

    expect(useSettingsMobileNavigationStore.getState().isOpen).toBe(false);
  });
});
