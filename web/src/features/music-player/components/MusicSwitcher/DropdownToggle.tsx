import { MdMoreVert } from "react-icons/md";

const DropdownToggle = () => {
  return (
    <button
      aria-label="Music options"
      tabIndex={0}
      className="dropdown-toggle btn btn-ghost btn-circle btn-sm"
    >
      <MdMoreVert aria-hidden="true" size={24} />
    </button>
  );
};

export default DropdownToggle;
