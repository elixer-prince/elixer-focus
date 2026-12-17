const DropdownToggle = () => {
  return (
    <button
      type="button"
      aria-label="Switch song options"
      aria-haspopup="true"
      tabIndex={0}
      className="dropdown-toggle btn btn-ghost btn-circle btn-sm"
    >
      Switch Song
    </button>
  );
};

export default DropdownToggle;
