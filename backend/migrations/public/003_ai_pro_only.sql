-- AI features are part of Pro and Enterprise only (decided Dec 2026).
-- Standard keeps everything else; demo accounts run on Pro and keep AI.
DELETE FROM public.plan_features pf
 USING public.plans p, public.features f
 WHERE pf.plan_id = p.id AND pf.feature_id = f.id
   AND p.code = 'standard'
   AND f.code IN ('ai_basic', 'ai_pro_reports', 'ai_pro_assistant');
