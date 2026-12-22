import { MdSettings } from "react-icons/md";

const DropdownToggle = () => {
  return (
    <button
      aria-label="Music settings"
      tabIndex={0}
      className="dropdown-toggle btn btn-ghost btn-circle size-11"
    >
      <MdSettings aria-hidden="true" className="size-6" focusable="false" />
    </button>
  );
};

export default DropdownToggle;
