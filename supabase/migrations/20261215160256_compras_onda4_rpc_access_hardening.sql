-- O Supabase concede EXECUTE a anon por padrão em funções novas; remover explicitamente.
-- A superfície de leitura permanece disponível somente a authenticated e service_role.
REVOKE ALL ON FUNCTION public.compras_onda4_atas_pagina(integer, integer, text, text) FROM anon, PUBLIC;
REVOKE ALL ON FUNCTION public.compras_onda4_saldos_pagina(integer, integer, text, integer) FROM anon, PUBLIC;
REVOKE ALL ON FUNCTION public.compras_onda4_resumo() FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.compras_onda4_atas_pagina(integer, integer, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.compras_onda4_saldos_pagina(integer, integer, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.compras_onda4_resumo() TO authenticated;
