import useFocusRing from "@/features/countdown-timer/hooks/useFocusRing";

const EndDot = ({ isPulsing }: { isPulsing: boolean }) => {
  const { radius, angleDeg, CENTER } = useFocusRing();

  return (
    <circle
      className={
        "fill-primary text-primary" + (isPulsing ? " focus-ring-pulse" : "")
      }
      cx={CENTER + radius}
      cy={CENTER}
      r={12}
      style={{
        transformBox: "view-box",
        transformOrigin: "center",
        transform: `rotate(${angleDeg}deg)`,
        transition: "transform 1s linear",
        ...(isPulsing
          ? {}
          : { filter: "drop-shadow(0 0 0.25rem currentColor)" }),
      }}
    />
  );
};

export default EndDot;
