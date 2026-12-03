CREATE OR REPLACE FUNCTION public.choose_account_type(account_type text)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$ BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Inicie sessão'; END IF;
 IF account_type NOT IN ('client','professional') THEN RAISE EXCEPTION 'Tipo inválido'; END IF;
 IF account_type='professional' THEN RAISE EXCEPTION 'Contas profissionais são atribuídas apenas pela administração'; END IF;
END $function$;