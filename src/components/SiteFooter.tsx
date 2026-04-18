import { Link } from "@tanstack/react-router";

export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-background">
      <div className="mx-auto max-w-6xl px-6 py-16">
        <div className="grid gap-12 md:grid-cols-4">
          <div className="md:col-span-2">
            <p className="font-serif text-xl tracking-tight">
              Global <span className="italic text-accent">Online</span> University
            </p>
            <p className="mt-3 max-w-sm text-sm text-muted-foreground">
              A new kind of language school. Real teachers, real classrooms, real classmates —
              wherever you are in the world.
            </p>
          </div>

          <div>
            <h4 className="font-sans text-xs font-medium uppercase tracking-widest text-muted-foreground">
              Explore
            </h4>
            <ul className="mt-4 space-y-2 text-sm">
              <li><Link to="/courses" className="hover:text-accent">Courses</Link></li>
              <li><Link to="/how-it-works" className="hover:text-accent">How It Works</Link></li>
              <li><Link to="/about" className="hover:text-accent">About</Link></li>
              <li><Link to="/about" hash="apply" className="hover:text-accent">Apply</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="font-sans text-xs font-medium uppercase tracking-widest text-muted-foreground">
              Students
            </h4>
            <ul className="mt-4 space-y-2 text-sm">
              <li><button className="hover:text-accent">Student Login</button></li>
              <li><a href="mailto:hello@globalonline.university" className="hover:text-accent">hello@globalonline.university</a></li>
            </ul>
          </div>
        </div>

        <div className="mt-16 flex flex-col items-start justify-between gap-3 border-t border-border pt-6 text-xs text-muted-foreground md:flex-row md:items-center">
          <p>© {new Date().getFullYear()} Global Online University. All rights reserved.</p>
          <p className="italic">Built with care, not corporate nonsense.</p>
        </div>
      </div>
    </footer>
  );
}
