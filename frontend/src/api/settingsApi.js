const API_BASE = import.meta.env.VITE_API_URL || '/api';

export const getCompanySettings = async (token) => {
  const response = await fetch(`${API_BASE}/settings/company`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error('Failed to load company settings');
  const data = await response.json();
  
  // Преобразуем данные из API в формат формы
  return {
    company_name: data.name || "",
    company_address: data.address || "",
    company_vat_number: data.vat_number || "",
    company_bank_name: data.bank_name || "",
    company_bank_account: data.bank_account || "",
    company_bank_code: data.bank_code || "",
    company_email: data.email || "",
    company_phone: data.phone || "",
    company_website: data.website || "",
    invoice_prefix: data.invoice_prefix || "",
    work_start: data.work_start || "10:00",
    work_end: data.work_end || "20:00",
    work_days: Array.isArray(data.work_days) ? data.work_days.map(Number) : [1, 2, 3, 4, 5, 6],
    revenue_goal_month: data.revenue_goal_month ?? "",
    theme: data.theme || "teal",
    logo_url: data.logo_url || null,
    id: data.id || null,
  };
};

export const updateCompanySettings = async (token, formData) => {
  // Преобразуем данные из формы в формат API
  const payload = {
    name: formData.company_name,
    address: formData.company_address,
    vat_number: formData.company_vat_number,
    bank_name: formData.company_bank_name,
    bank_account: formData.company_bank_account,
    bank_code: formData.company_bank_code,
    email: formData.company_email,
    phone: formData.company_phone,
    website: formData.company_website,
    invoice_prefix: formData.invoice_prefix,
    work_start: formData.work_start,
    work_end: formData.work_end,
    work_days: formData.work_days,
    revenue_goal_month: formData.revenue_goal_month === "" ? null : Number(formData.revenue_goal_month),
    theme: formData.theme,
    ...(formData.logo_url === null ? { logo_url: null } : {}),
  };

  const response = await fetch(`${API_BASE}/settings/company`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.message || 'Failed to update company settings');
  return data;
};