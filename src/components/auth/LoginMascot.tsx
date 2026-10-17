import mascot320 from "@/assets/mascot-lean-greet-320.webp";
import mascot640 from "@/assets/mascot-lean-greet-640.webp";

// Both sign-in routes anchor the mascot to the card wrapper, outside its clipped panels.
export function LoginMascot() {
  return (
    <img
      src={mascot640}
      srcSet={`${mascot320} 320w, ${mascot640} 640w`}
      sizes="(min-width: 1024px) 320px, (min-width: 640px) 340px, 160px"
      width={640}
      height={640}
      fetchPriority="high"
      alt=""
      aria-hidden="true"
      className="pwa-login-mascot pointer-events-none absolute -right-[31px] top-20 z-20 w-40 select-none sm:-right-[65px] sm:top-16 sm:w-85 lg:-right-[61px] lg:top-8 lg:w-80"
    />
  );
}
