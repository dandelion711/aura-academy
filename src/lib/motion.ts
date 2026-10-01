import gsap from "gsap";
import { useGSAP } from "@gsap/react";

// TanStack Start also imports this module on the server.
if (typeof window !== "undefined") gsap.registerPlugin(useGSAP);

export { gsap, useGSAP };
