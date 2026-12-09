import useFocusRing from "@/features/countdown-timer/hooks/useFocusRing";

const EndDot = () => {
  const { radius, angleDeg, CENTER } = useFocusRing();

  return (
    <circle
      className="fill-primary text-primary"
      cx={CENTER + radius}
      cy={CENTER}
      r={12}
      style={{
        transformBox: "view-box",
        transformOrigin: "center",
        transform: `rotate(${angleDeg}deg)`,
        transition: "transform 1s linear",
      }}
    />
  );
};

export default EndDot;
