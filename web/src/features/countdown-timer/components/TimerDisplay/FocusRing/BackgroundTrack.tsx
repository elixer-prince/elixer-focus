import useFocusRing from "@/features/countdown-timer/hooks/useFocusRing";

const BackgroundTrack = ({ isActive = false }: { isActive?: boolean }) => {
  const { radius, CENTER } = useFocusRing();
  const ringClasses = isActive
    ? "stroke-primary text-primary fill-none stroke-8"
    : "stroke-primary-content/25 text-primary fill-none stroke-8";

  return <circle className={ringClasses} cx={CENTER} cy={CENTER} r={radius} />;
};

export default BackgroundTrack;
