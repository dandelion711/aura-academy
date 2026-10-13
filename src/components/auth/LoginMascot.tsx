import mascotLeanGreet from "@/assets/mascot-lean-greet.png";

// Both sign-in routes anchor the mascot to the card wrapper, outside its clipped panels.
export function LoginMascot() {
  return (
    <img
      src={mascotLeanGreet}
      alt=""
      aria-hidden="true"
      className="pwa-login-mascot pointer-events-none absolute -right-[31px] top-20 z-20 w-40 select-none sm:-right-[65px] sm:top-16 sm:w-85 lg:-right-[61px] lg:top-8 lg:w-80"
    />
  );
}
