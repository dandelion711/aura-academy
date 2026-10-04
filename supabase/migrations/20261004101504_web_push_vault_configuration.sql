-- Encrypted delivery credentials are visible only to the trusted Edge Function.
-- Browser roles cannot read this RPC, Vault, or any VAPID private material.
create function public.get_web_push_configuration() returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_config jsonb;
begin
  select jsonb_object_agg(name, decrypted_secret) into v_config
    from vault.decrypted_secrets
    where name in ('aura_web_push_public_key', 'aura_web_push_private_key',
      'aura_web_push_subject', 'aura_web_push_job_token');
  return jsonb_build_object(
    'publicKey', v_config->>'aura_web_push_public_key',
    'privateKey', v_config->>'aura_web_push_private_key',
    'subject', v_config->>'aura_web_push_subject',
    'jobToken', v_config->>'aura_web_push_job_token');
end $$;
revoke all on function public.get_web_push_configuration() from public, anon, authenticated;
grant execute on function public.get_web_push_configuration() to service_role;
