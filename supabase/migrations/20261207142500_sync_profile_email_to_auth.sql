-- Keep auth.users.email automatically synchronized whenever a school admin
-- updates a staff/student email on public.profiles (One-Brain identity sync).
CREATE OR REPLACE FUNCTION public.sync_profile_email_to_auth()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_new_email TEXT := lower(btrim(COALESCE(NEW.email, '')));
  v_old_email TEXT := lower(btrim(COALESCE(OLD.email, '')));
BEGIN
  IF v_new_email <> '' AND v_new_email <> v_old_email THEN
    -- Only update auth.users if no other auth user already owns v_new_email
    IF NOT EXISTS (
      SELECT 1 FROM auth.users
      WHERE lower(email) = v_new_email
        AND (NEW.auth_user_id IS NULL OR id <> NEW.auth_user_id)
    ) THEN
      IF NEW.auth_user_id IS NOT NULL THEN
        UPDATE auth.users
        SET email = v_new_email, updated_at = NOW()
        WHERE id = NEW.auth_user_id;
      ELSE
        UPDATE auth.users
        SET email = v_new_email, updated_at = NOW()
        WHERE lower(email) = v_old_email
          AND COALESCE(raw_user_meta_data ->> 'college_id', '') = COALESCE(NEW.college_id, '');
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_sync_email_to_auth ON public.profiles;
CREATE TRIGGER trg_profiles_sync_email_to_auth
  AFTER UPDATE OF email ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_profile_email_to_auth();
