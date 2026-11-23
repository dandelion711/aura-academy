export type ManagedStatus = "active" | "paused" | "archived";
export type ManagedRole = "student" | "teacher";

export type ManageUserRequestBody = {
  action: "create" | "update" | "archive" | "delete";
  userId?: string;
  role?: ManagedRole;
  fullName?: string;
  email?: string;
  password?: string;
  status?: string;
};

export type ExistingProfile = {
  id: string;
  role: string;
  status: string;
  full_name: string;
  email: string;
};

export type ManageUserServices = {
  authenticate: (authorization: string) => Promise<{ id: string; readOnly: boolean } | null>;
  loadProfile: (id: string) => Promise<ExistingProfile | null>;
  createAuthUser: (input: {
    email: string;
    password: string;
    role: ManagedRole;
    fullName: string;
  }) => Promise<{ id: string; email: string }>;
  deleteAuthUser: (id: string) => Promise<void>;
  updateAuthUser: (
    id: string,
    input: {
      email?: string;
      fullName?: string;
      password?: string;
      banDuration?: "876000h" | "none";
    },
  ) => Promise<void>;
  updateProfile: (
    id: string,
    input: { role?: ManagedRole; full_name?: string; email?: string; status?: ManagedStatus },
  ) => Promise<{ id: string; role: string }>;
  recordTeacherCreatedStudent: (teacherId: string, studentId: string) => Promise<void>;
  ensureBillingAccount: (studentId: string) => Promise<void>;
  userHasCourseRecords: (userId: string) => Promise<boolean>;
};

export class ManageUserError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function validStatusForRole(role: string, status: string): status is ManagedStatus {
  if (role === "teacher")
    return status === "active" || status === "paused" || status === "archived";
  if (role === "student") return status === "active" || status === "paused";
  return false;
}

function banForStatus(status: ManagedStatus): "876000h" | "none" {
  return status === "active" ? "none" : "876000h";
}

export function createManageUserHandler(services: ManageUserServices) {
  return async (request: Request): Promise<Response> => {
    if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
    if (request.method !== "POST") return response({ error: "Method not allowed" }, 405);

    const authorization = request.headers.get("Authorization");
    if (!authorization) return response({ error: "Not authenticated" }, 401);

    try {
      const authUser = await services.authenticate(authorization);
      if (!authUser) return response({ error: "Not authenticated" }, 401);
      if (authUser.readOnly) return response({ error: "Audit accounts are read-only" }, 403);

      const caller = await services.loadProfile(authUser.id);
      if (!caller || caller.status !== "active")
        return response({ error: "An active portal account is required" }, 403);

      const raw = await request.text();
      if (raw.length > 4096) return response({ error: "Invalid request body" }, 400);
      let body: ManageUserRequestBody;
      try {
        body = JSON.parse(raw);
      } catch {
        return response({ error: "Invalid request body" }, 400);
      }
      if (!body || typeof body !== "object" || Array.isArray(body))
        return response({ error: "Invalid request body" }, 400);

      const canManageRole = (targetRole: string): targetRole is ManagedRole =>
        caller.role === "admin" && (targetRole === "student" || targetRole === "teacher");

      if (body.action === "create") {
        if (
          !body.role ||
          !(canManageRole(body.role) || (caller.role === "teacher" && body.role === "student"))
        )
          return response({ error: "You cannot create this account type" }, 403);
        const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
        const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
        if (!fullName || !email)
          return response({ error: "Full name and email are required" }, 400);
        if (typeof body.password !== "string" || body.password.length < 8)
          return response({ error: "Password must contain at least 8 characters" }, 400);

        const created = await services.createAuthUser({
          email,
          password: body.password,
          role: body.role,
          fullName,
        });

        try {
          const profile = await services.updateProfile(created.id, {
            role: body.role,
            full_name: fullName,
            email,
            status: "active",
          });
          if (!profile || profile.role !== body.role) {
            throw new ManageUserError("Could not assign the requested account role", 500);
          }
          if (caller.role === "teacher") {
            await services.recordTeacherCreatedStudent(authUser.id, created.id);
          }
          if (body.role === "student") {
            await services.ensureBillingAccount(created.id);
          }
        } catch (error) {
          await services.deleteAuthUser(created.id).catch(() => {});
          if (error instanceof ManageUserError)
            return response({ error: error.message }, error.status);
          return response(
            { error: error instanceof Error ? error.message : "Could not finish creating account" },
            500,
          );
        }

        return response({ user: { id: created.id, email: created.email } }, 201);
      }

      if (body.action === "archive") {
        if (!body.userId) return response({ error: "userId is required" }, 400);
        const target = await services.loadProfile(body.userId);
        if (!target || !canManageRole(target.role))
          return response({ error: "You cannot archive this account" }, 403);
        if (target.role !== "teacher")
          return response({ error: "Only teacher accounts can be archived" }, 400);
        if (target.status === "archived") return response({ archived: true, userId: body.userId });

        await services.updateAuthUser(body.userId, { banDuration: "876000h" });
        try {
          await services.updateProfile(body.userId, { status: "archived" });
        } catch (error) {
          await services
            .updateAuthUser(body.userId, {
              banDuration: target.status === "active" ? "none" : "876000h",
            })
            .catch(() => {});
          throw error;
        }
        return response({ archived: true, userId: body.userId });
      }

      if (body.action === "update") {
        if (!body.userId) return response({ error: "userId is required" }, 400);
        const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
        const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
        if (!fullName || !email)
          return response({ error: "Full name and email are required" }, 400);
        if (
          body.password !== undefined &&
          (typeof body.password !== "string" || body.password.length < 8)
        )
          return response({ error: "Password must contain at least 8 characters" }, 400);

        const target = await services.loadProfile(body.userId);
        if (!target || !canManageRole(target.role))
          return response({ error: "You cannot update this account" }, 403);

        const nextStatus = body.status;
        if (nextStatus !== undefined && !validStatusForRole(target.role, nextStatus))
          return response({ error: "Choose a valid account status" }, 400);

        await services.updateAuthUser(body.userId, {
          email,
          fullName,
          ...(body.password ? { password: body.password } : {}),
          ...(nextStatus !== undefined ? { banDuration: banForStatus(nextStatus) } : {}),
        });
        try {
          await services.updateProfile(body.userId, {
            full_name: fullName,
            email,
            ...(nextStatus !== undefined ? { status: nextStatus } : {}),
          });
        } catch (error) {
          await services
            .updateAuthUser(body.userId, {
              email: target.email,
              fullName: target.full_name,
              ...(nextStatus !== undefined
                ? { banDuration: target.status === "active" ? "none" : "876000h" }
                : {}),
            })
            .catch(() => {});
          throw error;
        }
        return response({ user: { id: body.userId, email } });
      }

      if (body.action === "delete") {
        if (!body.userId) return response({ error: "userId is required" }, 400);
        const target = await services.loadProfile(body.userId);
        if (!target || !canManageRole(target.role))
          return response({ error: "You cannot delete this account" }, 403);
        if (target.role === "teacher")
          return response(
            { error: "Teachers cannot be deleted. Archive the teacher account instead." },
            400,
          );
        if (await services.userHasCourseRecords(body.userId))
          return response(
            {
              error:
                "This student has cohort or payment history and cannot be deleted. Pause the account instead.",
            },
            409,
          );

        await services.deleteAuthUser(body.userId);
        return response({ deleted: true, userId: body.userId });
      }

      return response({ error: "Unsupported action" }, 400);
    } catch (error) {
      if (error instanceof ManageUserError) return response({ error: error.message }, error.status);
      return response({ error: "Could not complete this account change" }, 500);
    }
  };
}
