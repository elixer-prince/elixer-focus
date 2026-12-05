import {
  useTimeFormat,
  useSetTimeFormat,
  type TimeFormat,
} from "@/stores/date";

const formatOptions: {
  value: TimeFormat;
  label: string;
  description: string;
}[] = [
  {
    value: "12h",
    label: "12 Hour (AM/PM)",
    description: "Example: 02:30:45 PM",
  },
  {
    value: "24h",
    label: "24 Hour",
    description: "Example: 14:30:45",
  },
];

const TimeFormatContainer = () => {
  const timeFormat = useTimeFormat();
  const setTimeFormat = useSetTimeFormat();

  const handleChange = (format: TimeFormat) => {
    setTimeFormat(format);
  };

  return (
    <div className="space-y-3">
      {formatOptions.map((option) => (
        <label
          key={option.value}
          className="label min-h-12 cursor-pointer justify-start gap-3"
        >
          <input
            type="radio"
            name="time-format"
            className="radio radio-primary"
            value={option.value}
            checked={timeFormat === option.value}
            onChange={() => handleChange(option.value)}
          />
          <div className="flex flex-col">
            <span className="label-text font-medium">{option.label}</span>
            <span className="label-text-alt text-xs">{option.description}</span>
          </div>
        </label>
      ))}
    </div>
  );
};

export default TimeFormatContainer;
