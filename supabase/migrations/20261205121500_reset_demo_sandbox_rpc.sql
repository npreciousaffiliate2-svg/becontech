-- Strictly isolated 1-click reset function for the internal Sandbox Demo tenant (college_id = 'demo').
-- Hardcoded to 'demo' only — cannot accept any parameter and can NEVER touch any real client school.

CREATE OR REPLACE FUNCTION public.reset_demo_sandbox()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Clear only mutable demo records (preserves demo login profile, college, tenant_settings, subscription)
  DELETE FROM public.operational_records WHERE college_id = 'demo';
  DELETE FROM public.students WHERE college_id = 'demo';
  DELETE FROM public.student_ledgers WHERE college_id = 'demo';
  DELETE FROM public.official_receipts WHERE college_id = 'demo';
  DELETE FROM public.notifications WHERE college_id = 'demo';
  DELETE FROM public.support_tickets WHERE college_id = 'demo';
  DELETE FROM public.audit_logs WHERE college_id = 'demo';

  -- Reset demo tenant branding defaults
  UPDATE public.tenant_settings
  SET
    institution_name = 'OneCampusOS Demo College',
    institution_acronym = 'DEMO',
    admissions_open = true,
    maintenance_mode = false,
    portal_notices = '[]'::jsonb,
    updated_at = NOW()
  WHERE college_id = 'demo';

  -- Re-seed 2 Campuses
  INSERT INTO public.operational_records (id, college_id, record_kind, payload, updated_at) VALUES
  ('demo:registry.campuses:campus-demo-main', 'demo', 'registry.campuses', '{"id":"campus-demo-main","code":"MAIN","name":"Main Campus (Lagos)","address":"14 Innovation Avenue, Victoria Island","city":"Lagos","phone":"+234 800 000 1001","coordinator":"Dr. Chidi Okonkwo","isMain":true}'::jsonb, NOW()),
  ('demo:registry.campuses:campus-demo-annex', 'demo', 'registry.campuses', '{"id":"campus-demo-annex","code":"ANX","name":"Ikeja Annex Campus","address":"28 Oba Akran Avenue, Ikeja","city":"Lagos","phone":"+234 800 000 1002","coordinator":"Mrs. Amina Garba","isMain":false}'::jsonb, NOW());

  -- Re-seed 3 Departments
  INSERT INTO public.operational_records (id, college_id, record_kind, payload, updated_at) VALUES
  ('demo:registry.departments:dept-demo-che', 'demo', 'registry.departments', '{"id":"dept-demo-che","name":"Community Health Department","code":"CHE","hod":"Dr. Chidi Okonkwo","hodTitle":"Head of Department","hodEmail":"chidi.okonkwo@demo.onecampusos.com","hodPhone":"+234 800 000 1011","office":"Block A, Room 101","approvedQuota":200,"programmesCount":2,"studentsCount":3,"facultyCount":2,"accreditationStatus":"FULL","accreditationValidUntil":"October 2029","regulatoryBody":"CHPRBN","regulatoryBodyFull":"Community Health Practitioners Registration Board","programmes":[{"name":"Community Health Extension Worker (CHEW)","duration":"3-Year Diploma","students":2},{"name":"Junior Community Health Worker (JCHEW)","duration":"2-Year Certificate","students":1}],"courses":[]}'::jsonb, NOW()),
  ('demo:registry.departments:dept-demo-mls', 'demo', 'registry.departments', '{"id":"dept-demo-mls","name":"Medical Laboratory Science","code":"MLS","hod":"Mrs. Amina Garba","hodTitle":"Head of Department","hodEmail":"amina.garba@demo.onecampusos.com","hodPhone":"+234 800 000 1012","office":"Science Complex, Room 204","approvedQuota":150,"programmesCount":1,"studentsCount":2,"facultyCount":1,"accreditationStatus":"FULL","accreditationValidUntil":"September 2029","regulatoryBody":"MLSCN","regulatoryBodyFull":"Medical Laboratory Science Council","programmes":[{"name":"Medical Laboratory Technician (MLT)","duration":"3-Year Diploma","students":2}],"courses":[]}'::jsonb, NOW()),
  ('demo:registry.departments:dept-demo-him', 'demo', 'registry.departments', '{"id":"dept-demo-him","name":"Health Information Management","code":"HIM","hod":"Mr. Tunde Balogun","hodTitle":"Head of Department","hodEmail":"tunde.balogun@demo.onecampusos.com","hodPhone":"+234 800 000 1013","office":"ICT Wing, Room 105","approvedQuota":120,"programmesCount":1,"studentsCount":1,"facultyCount":1,"accreditationStatus":"FULL","accreditationValidUntil":"November 2029","regulatoryBody":"HRORBN","regulatoryBodyFull":"Health Records Officers Registration Board","programmes":[{"name":"National Diploma in Health Information (ND HIM)","duration":"2-Year National Diploma","students":1}],"courses":[]}'::jsonb, NOW());

  -- Re-seed 4 Courses
  INSERT INTO public.operational_records (id, college_id, record_kind, payload, updated_at) VALUES
  ('demo:registry.courses:CHE 101', 'demo', 'registry.courses', '{"code":"CHE 101","title":"Introduction to Primary Healthcare","department":"Community Health Department","departmentCode":"CHE","level":"100 Level","semester":"First Semester","creditUnits":3,"lectureHours":2,"practicalHours":1,"lecturer":"Dr. Chidi Okonkwo"}'::jsonb, NOW()),
  ('demo:registry.courses:CHE 201', 'demo', 'registry.courses', '{"code":"CHE 201","title":"Maternal & Child Health Clinics","department":"Community Health Department","departmentCode":"CHE","level":"200 Level","semester":"First Semester","creditUnits":4,"lectureHours":2,"practicalHours":2,"lecturer":"Dr. Chidi Okonkwo"}'::jsonb, NOW()),
  ('demo:registry.courses:MLS 101', 'demo', 'registry.courses', '{"code":"MLS 101","title":"Clinical Hematology & Lab Safety","department":"Medical Laboratory Science","departmentCode":"MLS","level":"100 Level","semester":"First Semester","creditUnits":3,"lectureHours":2,"practicalHours":1,"lecturer":"Mrs. Amina Garba"}'::jsonb, NOW()),
  ('demo:registry.courses:HIM 101', 'demo', 'registry.courses', '{"code":"HIM 101","title":"Medical Terminology & Health Records","department":"Health Information Management","departmentCode":"HIM","level":"100 Level","semester":"First Semester","creditUnits":3,"lectureHours":2,"practicalHours":1,"lecturer":"Mr. Tunde Balogun"}'::jsonb, NOW());

  -- Re-seed 4 Staff Members (with full Licensing Audit fields)
  INSERT INTO public.operational_records (id, college_id, record_kind, payload, updated_at) VALUES
  ('demo:staff.members:stf-demo-01', 'demo', 'staff.members', '{"id":"stf-demo-01","campusId":"campus-demo-main","staffId":"DEMO/ACAD/0001","fullName":"Dr. Chidi Okonkwo","credentials":"MBBS, MPH","designation":"Senior Lecturer & HOD","departmentCode":"CHE","departmentName":"Community Health Department","employmentType":"FULL_TIME","employmentStatus":"ACTIVE","licenseBody":"CHPRBN","licenseNumber":"CHPRBN/2026/8814","licenseExpiry":"2028-12-31","licenseStatus":"VERIFIED_CURRENT","email":"chidi.okonkwo@demo.onecampusos.com","phone":"+234 800 000 1011","basicSalaryKobo":32000000,"hazardAllowanceKobo":4000000,"teachingAllowanceKobo":3500000,"payeTaxKobo":2800000,"pensionKobo":2560000}'::jsonb, NOW()),
  ('demo:staff.members:stf-demo-02', 'demo', 'staff.members', '{"id":"stf-demo-02","campusId":"campus-demo-annex","staffId":"DEMO/ACAD/0002","fullName":"Mrs. Amina Garba","credentials":"BMLS, MSc","designation":"Chief Lab Scientist & HOD","departmentCode":"MLS","departmentName":"Medical Laboratory Science","employmentType":"FULL_TIME","employmentStatus":"ACTIVE","licenseBody":"MLSCN","licenseNumber":"MLSCN/2026/4421","licenseExpiry":"2028-11-30","licenseStatus":"VERIFIED_CURRENT","email":"amina.garba@demo.onecampusos.com","phone":"+234 800 000 1012","basicSalaryKobo":29000000,"hazardAllowanceKobo":3500000,"teachingAllowanceKobo":3000000,"payeTaxKobo":2400000,"pensionKobo":2320000}'::jsonb, NOW()),
  ('demo:staff.members:stf-demo-03', 'demo', 'staff.members', '{"id":"stf-demo-03","campusId":"campus-demo-main","staffId":"DEMO/ACAD/0003","fullName":"Mr. Tunde Balogun","credentials":"HND, BSc HIM","designation":"Lecturer I & HOD","departmentCode":"HIM","departmentName":"Health Information Management","employmentType":"FULL_TIME","employmentStatus":"ACTIVE","licenseBody":"HRORBN","licenseNumber":"HRORBN/2026/3109","licenseExpiry":"2028-10-31","licenseStatus":"VERIFIED_CURRENT","email":"tunde.balogun@demo.onecampusos.com","phone":"+234 800 000 1013","basicSalaryKobo":24000000,"hazardAllowanceKobo":2000000,"teachingAllowanceKobo":2500000,"payeTaxKobo":1900000,"pensionKobo":1920000}'::jsonb, NOW()),
  ('demo:staff.members:stf-demo-04', 'demo', 'staff.members', '{"id":"stf-demo-04","campusId":"campus-demo-annex","staffId":"DEMO/ADM/0004","fullName":"Mrs. Grace Eze","credentials":"BSc Accounting, ACA","designation":"School Bursar","departmentCode":"GENERAL","departmentName":"Bursary & Accounts","employmentType":"ADMINISTRATIVE","employmentStatus":"ACTIVE","licenseBody":"ICAN","licenseNumber":"ICAN/ACA/55201","licenseExpiry":"2028-12-31","licenseStatus":"VERIFIED_CURRENT","email":"grace.eze@demo.onecampusos.com","phone":"+234 800 000 1014","basicSalaryKobo":28000000,"hazardAllowanceKobo":1500000,"teachingAllowanceKobo":0,"payeTaxKobo":2100000,"pensionKobo":2240000}'::jsonb, NOW());

  -- Re-seed 6 Students
  INSERT INTO public.students (id, college_id, matric_number, full_name, email, phone, department_code, programme, level, cgpa, fees_status, clinical_clearance, attendance_percentage, status, details) VALUES
  ('stu-demo-01', 'demo', 'DEMO/CHE/2026/001', 'Zainab Abdullahi', 'zainab.abdullahi@demo.onecampusos.com', '+234 803 111 2001', 'CHE', 'Community Health Extension Worker (CHEW)', '200 Level', 4.42, 'PAID', 'CLEARED', 92, 'ACTIVE', '{"campusId":"campus-demo-main","gender":"Female","stateOfOrigin":"Kano","lga":"Nassarawa","bloodGroup":"O+","genotype":"AA","hepatitisB":"Vaccinated"}'::jsonb),
  ('stu-demo-02', 'demo', 'DEMO/CHE/2026/002', 'Samuel Okafor', 'samuel.okafor@demo.onecampusos.com', '+234 803 111 2002', 'CHE', 'Community Health Extension Worker (CHEW)', '100 Level', 3.95, 'PAID', 'CLEARED', 88, 'ACTIVE', '{"campusId":"campus-demo-main","gender":"Male","stateOfOrigin":"Anambra","lga":"Awka South","bloodGroup":"A+","genotype":"AA","hepatitisB":"Vaccinated"}'::jsonb),
  ('stu-demo-03', 'demo', 'DEMO/MLS/2026/003', 'Esther Adewale', 'esther.adewale@demo.onecampusos.com', '+234 803 111 2003', 'MLS', 'Medical Laboratory Technician (MLT)', '200 Level', 4.65, 'PAID', 'CLEARED', 95, 'ACTIVE', '{"campusId":"campus-demo-annex","gender":"Female","stateOfOrigin":"Oyo","lga":"Ibadan North","bloodGroup":"B+","genotype":"AA","hepatitisB":"Vaccinated"}'::jsonb),
  ('stu-demo-04', 'demo', 'DEMO/MLS/2026/004', 'Ibrahim Musa', 'ibrahim.musa@demo.onecampusos.com', '+234 803 111 2004', 'MLS', 'Medical Laboratory Technician (MLT)', '100 Level', 3.60, 'PARTIAL', 'PENDING', 81, 'ACTIVE', '{"campusId":"campus-demo-annex","gender":"Male","stateOfOrigin":"Kaduna","lga":"Zaria","bloodGroup":"O+","genotype":"AS","hepatitisB":"Not Known / Pending Test"}'::jsonb),
  ('stu-demo-05', 'demo', 'DEMO/HIM/2026/005', 'Chidinma Nwosu', 'chidinma.nwosu@demo.onecampusos.com', '+234 803 111 2005', 'HIM', 'National Diploma in Health Information (ND HIM)', '100 Level', 4.18, 'PAID', 'CLEARED', 90, 'ACTIVE', '{"campusId":"campus-demo-main","gender":"Female","stateOfOrigin":"Imo","lga":"Owerri Municipal","bloodGroup":"A+","genotype":"AA","hepatitisB":"Vaccinated"}'::jsonb),
  ('stu-demo-06', 'demo', 'DEMO/CHE/2026/006', 'David Akpan', 'david.akpan@demo.onecampusos.com', '+234 803 111 2006', 'CHE', 'Junior Community Health Worker (JCHEW)', '100 Level', 3.45, 'OWING', 'PENDING', 78, 'ACTIVE', '{"campusId":"campus-demo-annex","gender":"Male","stateOfOrigin":"Akwa Ibom","lga":"Uyo","bloodGroup":"Not Known / Pending Test","genotype":"Not Known / Pending Test","hepatitisB":"Not Known / Pending Test"}'::jsonb);

  INSERT INTO public.operational_records (id, college_id, record_kind, payload, updated_at)
  SELECT
    'demo:sis.students:' || id,
    'demo',
    'sis.students',
    jsonb_build_object(
      'id', id,
      'matricNumber', matric_number,
      'fullName', full_name,
      'email', email,
      'phone', phone,
      'departmentCode', department_code,
      'department', CASE department_code WHEN 'CHE' THEN 'Community Health Department' WHEN 'MLS' THEN 'Medical Laboratory Science' ELSE 'Health Information Management' END,
      'programme', programme,
      'level', level,
      'cgpa', cgpa,
      'feesStatus', fees_status,
      'clinicalClearance', clinical_clearance,
      'attendancePct', attendance_percentage,
      'status', status
    ) || COALESCE(details, '{}'::jsonb),
    NOW()
  FROM public.students
  WHERE college_id = 'demo';

  -- Re-seed 4 Admission Applicants (covering APPLIED, SCREENED, ADMITTED, and ENROLLED tabs)
  INSERT INTO public.operational_records (id, college_id, record_kind, payload, updated_at) VALUES
  ('demo:admissions.candidates:cand-demo-01', 'demo', 'admissions.candidates', '{"id":"cand-demo-01","applicationNumber":"DEMO/APP/2026/001","fullName":"Aisha Bello","email":"aisha.bello@demo.onecampusos.com","phone":"+234 805 200 0001","gender":"Female","stateOfOrigin":"Lagos","lga":"Ikeja","country":"Nigeria","programme":"Community Health Extension Worker (CHEW)","programmeCode":"CHE","department":"Community Health Department","regulatoryBody":"CHPRBN","olevelExamType":"WAEC (SSCE)","olevelExamYear":"2025","olevelStatus":"VERIFIED","olevelSubjects":[{"subject":"English","grade":"B3"},{"subject":"Mathematics","grade":"C4"},{"subject":"Biology","grade":"B2"},{"subject":"Chemistry","grade":"C5"},{"subject":"Physics","grade":"C4"}],"cbtScore":78,"cbtDate":"2026-10-15","status":"ADMITTED","applicationFeePaid":true,"acceptanceFeePaid":true}'::jsonb, NOW()),
  ('demo:admissions.candidates:cand-demo-02', 'demo', 'admissions.candidates', '{"id":"cand-demo-02","applicationNumber":"DEMO/APP/2026/002","fullName":"Daniel Ogunleye","email":"daniel.ogunleye@demo.onecampusos.com","phone":"+234 805 200 0002","gender":"Male","stateOfOrigin":"Ogun","lga":"Abeokuta South","country":"Nigeria","programme":"Medical Laboratory Technician (MLT)","programmeCode":"MLS","department":"Medical Laboratory Science","regulatoryBody":"MLSCN","olevelExamType":"NECO","olevelExamYear":"2025","olevelStatus":"VERIFIED","olevelSubjects":[{"subject":"English","grade":"C4"},{"subject":"Mathematics","grade":"B3"},{"subject":"Biology","grade":"B3"},{"subject":"Chemistry","grade":"B2"},{"subject":"Physics","grade":"C5"}],"cbtScore":71,"cbtDate":"2026-10-16","status":"SCREENED","applicationFeePaid":true,"acceptanceFeePaid":false}'::jsonb, NOW()),
  ('demo:admissions.candidates:cand-demo-03', 'demo', 'admissions.candidates', '{"id":"cand-demo-03","applicationNumber":"DEMO/APP/2026/003","fullName":"Mercy Danjuma","email":"mercy.danjuma@demo.onecampusos.com","phone":"+234 805 200 0003","gender":"Female","stateOfOrigin":"Plateau","lga":"Jos North","country":"Nigeria","programme":"National Diploma in Health Information (ND HIM)","programmeCode":"HIM","department":"Health Information Management","regulatoryBody":"HRORBN","olevelExamType":"WAEC (SSCE)","olevelExamYear":"2025","olevelStatus":"PENDING","olevelSubjects":[{"subject":"English","grade":"B2"},{"subject":"Mathematics","grade":"C4"},{"subject":"Biology","grade":"C4"},{"subject":"Chemistry","grade":"C6"},{"subject":"Physics","grade":"C5"}],"cbtScore":0,"cbtDate":"Pending","status":"APPLIED","applicationFeePaid":true,"acceptanceFeePaid":false}'::jsonb, NOW()),
  ('demo:admissions.candidates:cand-demo-04', 'demo', 'admissions.candidates', '{"id":"cand-demo-04","applicationNumber":"DEMO/APP/2026/004","fullName":"Zainab Abdullahi","email":"zainab.abdullahi@demo.onecampusos.com","phone":"+234 803 111 2001","gender":"Female","stateOfOrigin":"Lagos","lga":"Ikeja","country":"Nigeria","programme":"Community Health Extension Worker (CHEW)","programmeCode":"CHE","department":"Community Health Department","regulatoryBody":"CHPRBN","olevelExamType":"WAEC (SSCE)","olevelExamYear":"2025","olevelStatus":"VERIFIED","olevelSubjects":[{"subject":"English","grade":"B2"},{"subject":"Mathematics","grade":"B3"},{"subject":"Biology","grade":"A1"},{"subject":"Chemistry","grade":"B3"},{"subject":"Physics","grade":"C4"}],"cbtScore":84,"cbtDate":"2026-10-12","status":"ENROLLED","applicationFeePaid":true,"acceptanceFeePaid":true,"matricNumber":"DEMO/CHE/2026/001"}'::jsonb, NOW());

  -- Re-seed Entrance Exam CBT Questions
  INSERT INTO public.operational_records (id, college_id, record_kind, payload, updated_at) VALUES
  ('demo:admissions.entrance_questions:eq-demo-01', 'demo', 'admissions.entrance_questions', '{"id":"eq-demo-01","subject":"Biology","question":"Which blood cells are primarily responsible for fighting infections in the human body?","options":["White blood cells (Leukocytes)","Red blood cells (Erythrocytes)","Platelets (Thrombocytes)","Plasma proteins"],"correctIndex":0,"marks":10}'::jsonb, NOW()),
  ('demo:admissions.entrance_questions:eq-demo-02', 'demo', 'admissions.entrance_questions', '{"id":"eq-demo-02","subject":"English","question":"Choose the option that best completes the sentence: The clinical supervisor insisted that every trainee ___ punctual.","options":["be","was","were","is being"],"correctIndex":0,"marks":10}'::jsonb, NOW());

  -- Re-seed Bursary Ledgers & Receipts
  INSERT INTO public.student_ledgers (id, college_id, student_id, matric_number, entry_type, category, description, amount_kobo, balance_after_kobo, reference_id, created_at) VALUES
  ('ldg-demo-01', 'demo', 'stu-demo-01', 'DEMO/CHE/2026/001', 'credit', 'TUITION', 'First Semester Tuition Fee Payment', 18500000, 0, 'DEMO-PAY-0001', NOW() - INTERVAL '12 days'),
  ('ldg-demo-02', 'demo', 'stu-demo-02', 'DEMO/CHE/2026/002', 'credit', 'TUITION', 'First Semester Tuition Fee Payment', 18500000, 0, 'DEMO-PAY-0002', NOW() - INTERVAL '9 days'),
  ('ldg-demo-03', 'demo', 'stu-demo-03', 'DEMO/MLS/2026/003', 'credit', 'TUITION', 'First Semester Tuition & Lab Fee', 21000000, 0, 'DEMO-PAY-0003', NOW() - INTERVAL '5 days'),
  ('ldg-demo-04', 'demo', 'stu-demo-04', 'DEMO/MLS/2026/004', 'credit', 'TUITION', 'First Installment Tuition Payment', 10500000, 10500000, 'DEMO-PAY-0004', NOW() - INTERVAL '2 days');

  INSERT INTO public.official_receipts (receipt_number, college_id, student_id, student_name, matric_number, programme, level, category, amount_kobo, payment_method, transaction_reference, gateway_reference, qr_verification_hash, issuer, paid_at) VALUES
  ('DEMO-RCT-2026-0001', 'demo', 'stu-demo-01', 'Zainab Abdullahi', 'DEMO/CHE/2026/001', 'Community Health Extension Worker (CHEW)', '200 Level', 'TUITION', 18500000, 'PAYSTACK', 'DEMO-PAY-0001', 'PSK-DEMO-0001', 'VERIFIED-DEMO-0001', 'Bursary Office', NOW() - INTERVAL '12 days'),
  ('DEMO-RCT-2026-0002', 'demo', 'stu-demo-02', 'Samuel Okafor', 'DEMO/CHE/2026/002', 'Community Health Extension Worker (CHEW)', '100 Level', 'TUITION', 18500000, 'PAYSTACK', 'DEMO-PAY-0002', 'PSK-DEMO-0002', 'VERIFIED-DEMO-0002', 'Bursary Office', NOW() - INTERVAL '9 days'),
  ('DEMO-RCT-2026-0003', 'demo', 'stu-demo-03', 'Esther Adewale', 'DEMO/MLS/2026/003', 'Medical Laboratory Technician (MLT)', '200 Level', 'TUITION', 21000000, 'BANK_TRANSFER', 'DEMO-PAY-0003', 'BNK-DEMO-0003', 'VERIFIED-DEMO-0003', 'Bursary Office', NOW() - INTERVAL '5 days'),
  ('DEMO-RCT-2026-0004', 'demo', 'stu-demo-04', 'Ibrahim Musa', 'DEMO/MLS/2026/004', 'Medical Laboratory Technician (MLT)', '100 Level', 'TUITION', 10500000, 'PAYSTACK', 'DEMO-PAY-0004', 'PSK-DEMO-0004', 'VERIFIED-DEMO-0004', 'Bursary Office', NOW() - INTERVAL '2 days');

  -- Re-seed Hostel Halls & Rooms
  INSERT INTO public.operational_records (id, college_id, record_kind, payload, updated_at) VALUES
  ('demo:hostels.halls:hall-demo-f', 'demo', 'hostels.halls', '{"id":"hall-demo-f","code":"UFH","name":"Unity Female Hall","gender":"FEMALE"}'::jsonb, NOW()),
  ('demo:hostels.halls:hall-demo-m', 'demo', 'hostels.halls', '{"id":"hall-demo-m","code":"EMH","name":"Emerald Male Hall","gender":"MALE"}'::jsonb, NOW()),
  ('demo:hostels.rooms:rm-demo-01', 'demo', 'hostels.rooms', '{"id":"rm-demo-01","roomCode":"UFH-101","blockCode":"UFH","blockName":"Unity Female Hall","gender":"FEMALE","floor":"Ground Floor","roomType":"QUAD_4BED","capacity":4,"occupied":1,"status":"AVAILABLE","amenities":["Solar Power","Ensuite Bath","Study Desk"],"occupants":[{"bedSlot":"Bed A","studentName":"Zainab Abdullahi","matricNo":"DEMO/CHE/2026/001","programme":"Community Health Extension Worker (CHEW)","level":"200 Level","phone":"+234 803 111 2001"}]}'::jsonb, NOW()),
  ('demo:hostels.rooms:rm-demo-02', 'demo', 'hostels.rooms', '{"id":"rm-demo-02","roomCode":"EMH-101","blockCode":"EMH","blockName":"Emerald Male Hall","gender":"MALE","floor":"Ground Floor","roomType":"DOUBLE_2BED","capacity":2,"occupied":1,"status":"AVAILABLE","amenities":["Solar Power","Wardrobe","Study Desk"],"occupants":[{"bedSlot":"Bed A","studentName":"Samuel Okafor","matricNo":"DEMO/CHE/2026/002","programme":"Community Health Extension Worker (CHEW)","level":"100 Level","phone":"+234 803 111 2002"}]}'::jsonb, NOW());

  -- Re-seed Inventory Items, Movements & Requisitions
  INSERT INTO public.operational_records (id, college_id, record_kind, payload, updated_at) VALUES
  ('demo:inventory.items:inv-demo-01', 'demo', 'inventory.items', '{"id":"inv-demo-01","sku":"INV-0001","name":"Binocular Compound Microscope","category":"MEDICAL_EQUIPMENT","unit":"Units","quantity":14,"reorderLevel":5,"unitCostKobo":28500000,"location":"Pathology Lab 1","campusId":"campus-demo-main","campusName":"Main Campus (Lagos)","supplier":"MedEquip Nigeria Ltd","condition":"GOOD","updatedAt":"2026-12-01T09:00:00Z"}'::jsonb, NOW()),
  ('demo:inventory.items:inv-demo-02', 'demo', 'inventory.items', '{"id":"inv-demo-02","sku":"INV-0002","name":"Disposable Latex Gloves (Box of 100)","category":"LAB_CONSUMABLES","unit":"Boxes","quantity":8,"reorderLevel":15,"unitCostKobo":850000,"location":"Central Medical Store","campusId":"campus-demo-main","campusName":"Main Campus (Lagos)","supplier":"HealthCare Supply Co.","condition":"GOOD","updatedAt":"2026-12-02T10:30:00Z"}'::jsonb, NOW()),
  ('demo:inventory.items:inv-demo-03', 'demo', 'inventory.items', '{"id":"inv-demo-03","sku":"INV-0003","name":"Exam Answer Booklets (Pack of 100)","category":"STATIONERY_OFFICE","unit":"Packs","quantity":42,"reorderLevel":10,"unitCostKobo":1200000,"location":"Exams & Records Store","campusId":"campus-demo-annex","campusName":"Ikeja Annex Campus","supplier":"EduPrint Press","condition":"GOOD","updatedAt":"2026-12-03T11:15:00Z"}'::jsonb, NOW()),
  ('demo:inventory.movements:mv-demo-01', 'demo', 'inventory.movements', '{"id":"mv-demo-01","itemId":"inv-demo-02","sku":"INV-0002","itemName":"Disposable Latex Gloves (Box of 100)","type":"STOCK_OUT","quantity":6,"balanceAfter":8,"departmentName":"Medical Laboratory Science","recipientOrSupplier":"Mrs. Amina Garba","reference":"MV-2026-0001","notes":"Weekly hematology lab practicals","recordedBy":"Store Officer","createdAt":"2026-12-02T10:30:00Z"}'::jsonb, NOW()),
  ('demo:inventory.requisitions:req-demo-01', 'demo', 'inventory.requisitions', '{"id":"req-demo-01","reqNumber":"REQ-2026-0001","itemId":"inv-demo-03","sku":"INV-0003","itemName":"Exam Answer Booklets (Pack of 100)","quantityRequested":5,"departmentName":"Community Health Department","requestedBy":"Dr. Chidi Okonkwo","purpose":"First Semester continuous assessment test","status":"PENDING","createdAt":"2026-12-04T09:15:00Z"}'::jsonb, NOW());

  -- Re-seed Bursary Fee Schedules (exact FeeItem fields)
  INSERT INTO public.operational_records (id, college_id, record_kind, payload, updated_at) VALUES
  ('demo:bursary.fee_items:fee-demo-01', 'demo', 'bursary.fee_items', '{"id":"fee-demo-01","title":"First Semester Tuition Fee","name":"First Semester Tuition Fee","category":"TUITION","amountKobo":18500000,"targetScope":"All Students","departmentCode":"ALL","level":"ALL","mandatory":true,"allowInstallments":true,"minInstallmentPercent":50,"maxInstallments":2,"isActive":true}'::jsonb, NOW()),
  ('demo:bursary.fee_items:fee-demo-02', 'demo', 'bursary.fee_items', '{"id":"fee-demo-02","title":"Clinical & Laboratory Practical Levy","name":"Clinical & Laboratory Practical Levy","category":"LABORATORY","amountKobo":2500000,"targetScope":"Medical Laboratory Science","departmentCode":"MLS","level":"ALL","mandatory":true,"allowInstallments":false,"minInstallmentPercent":100,"maxInstallments":1,"isActive":true}'::jsonb, NOW()),
  ('demo:bursary.fee_items:fee-demo-03', 'demo', 'bursary.fee_items', '{"id":"fee-demo-03","title":"Student Hostel Accommodation Fee","name":"Student Hostel Accommodation Fee","category":"HOSTEL","amountKobo":6500000,"targetScope":"Residential Students","departmentCode":"ALL","level":"ALL","mandatory":false,"allowInstallments":false,"minInstallmentPercent":100,"maxInstallments":1,"isActive":true}'::jsonb, NOW());

  -- Re-seed Academics & Exam Scores + Course Approval Workflow
  INSERT INTO public.operational_records (id, college_id, record_kind, payload, updated_at) VALUES
  ('demo:academics.scores:sc-demo-01', 'demo', 'academics.scores', '{"id":"sc-demo-01","studentId":"stu-demo-01","matricNumber":"DEMO/CHE/2026/001","studentName":"Zainab Abdullahi","courseCode":"CHE 201","caScore":27,"examScore":56,"total":83,"grade":"A","points":5.0,"status":"PUBLISHED"}'::jsonb, NOW()),
  ('demo:academics.scores:sc-demo-02', 'demo', 'academics.scores', '{"id":"sc-demo-02","studentId":"stu-demo-02","matricNumber":"DEMO/CHE/2026/002","studentName":"Samuel Okafor","courseCode":"CHE 101","caScore":24,"examScore":48,"total":72,"grade":"A","points":5.0,"status":"DRAFT"}'::jsonb, NOW()),
  ('demo:academics.scores:sc-demo-03', 'demo', 'academics.scores', '{"id":"sc-demo-03","studentId":"stu-demo-03","matricNumber":"DEMO/MLS/2026/003","studentName":"Esther Adewale","courseCode":"MLS 101","caScore":28,"examScore":58,"total":86,"grade":"A","points":5.0,"status":"PUBLISHED"}'::jsonb, NOW()),
  ('demo:academics.scores:sc-demo-04', 'demo', 'academics.scores', '{"id":"sc-demo-04","studentId":"stu-demo-05","matricNumber":"DEMO/HIM/2026/005","studentName":"Chidinma Nwosu","courseCode":"HIM 101","caScore":23,"examScore":45,"total":68,"grade":"B","points":4.0,"status":"SUBMITTED"}'::jsonb, NOW()),
  ('demo:academics.workflow:CHE 101', 'demo', 'academics.workflow', '{"id":"CHE 101","courseCode":"CHE 101","status":"DRAFT","updatedAt":"2026-12-01T10:00:00Z","updatedBy":"Nnanta Precious"}'::jsonb, NOW()),
  ('demo:academics.workflow:CHE 201', 'demo', 'academics.workflow', '{"id":"CHE 201","courseCode":"CHE 201","status":"PUBLISHED","updatedAt":"2026-12-03T14:00:00Z","updatedBy":"OneCampusOS Exam Office"}'::jsonb, NOW()),
  ('demo:academics.workflow:MLS 101', 'demo', 'academics.workflow', '{"id":"MLS 101","courseCode":"MLS 101","status":"PUBLISHED","updatedAt":"2026-12-03T14:00:00Z","updatedBy":"OneCampusOS Exam Office"}'::jsonb, NOW()),
  ('demo:academics.workflow:HIM 101', 'demo', 'academics.workflow', '{"id":"HIM 101","courseCode":"HIM 101","status":"SUBMITTED","updatedAt":"2026-12-04T09:00:00Z","updatedBy":"Mr. Tunde Balogun"}'::jsonb, NOW());

  -- Re-seed Timetable Venues & Class Schedules
  INSERT INTO public.operational_records (id, college_id, record_kind, payload, updated_at) VALUES
  ('demo:timetable.venues:ven-demo-01', 'demo', 'timetable.venues', '{"id":"ven-demo-01","venueCode":"LH-01","venueName":"Main Lecture Hall A","building":"Academic Block A, Ground Floor","capacity":150,"amenities":["Projector","Sound System","Solar Power"],"status":"AVAILABLE","currentClass":"CHE 101"}'::jsonb, NOW()),
  ('demo:timetable.venues:ven-demo-02', 'demo', 'timetable.venues', '{"id":"ven-demo-02","venueCode":"LAB-01","venueName":"Clinical Diagnostics Lab 1","building":"Science Complex, 1st Floor","capacity":45,"amenities":["Microscopes","Lab Benches","Safety Shower"],"status":"AVAILABLE","currentClass":"MLS 101"}'::jsonb, NOW()),
  ('demo:timetable.schedules:sch-demo-01', 'demo', 'timetable.schedules', '{"id":"sch-demo-01","courseCode":"CHE 101","courseTitle":"Introduction to Primary Healthcare","departmentCode":"CHE","departmentName":"Community Health Department","level":"100 Level","sessionType":"THEORY","day":"Monday","startTime":"09:00","endTime":"11:00","venueCode":"LH-01","venueName":"Main Lecture Hall A","instructorName":"Dr. Chidi Okonkwo","instructorId":"DEMO/ACAD/0001","creditUnits":3,"enrolledStudents":35,"clashDetected":false}'::jsonb, NOW()),
  ('demo:timetable.schedules:sch-demo-02', 'demo', 'timetable.schedules', '{"id":"sch-demo-02","courseCode":"MLS 101","courseTitle":"Clinical Hematology & Lab Safety","departmentCode":"MLS","departmentName":"Medical Laboratory Science","level":"100 Level","sessionType":"PRACTICAL_LAB","day":"Tuesday","startTime":"10:00","endTime":"12:00","venueCode":"LAB-01","venueName":"Clinical Diagnostics Lab 1","instructorName":"Mrs. Amina Garba","instructorId":"DEMO/ACAD/0002","creditUnits":3,"enrolledStudents":28,"clashDetected":false}'::jsonb, NOW()),
  ('demo:timetable.schedules:sch-demo-03', 'demo', 'timetable.schedules', '{"id":"sch-demo-03","courseCode":"HIM 101","courseTitle":"Medical Terminology & Health Records","departmentCode":"HIM","departmentName":"Health Information Management","level":"100 Level","sessionType":"THEORY","day":"Wednesday","startTime":"11:00","endTime":"13:00","venueCode":"LH-01","venueName":"Main Lecture Hall A","instructorName":"Mr. Tunde Balogun","instructorId":"DEMO/ACAD/0003","creditUnits":3,"enrolledStudents":24,"clashDetected":false}'::jsonb, NOW()),
  ('demo:timetable.practicals:prc-demo-01', 'demo', 'timetable.practicals', '{"id":"prc-demo-01","labName":"Clinical Diagnostics Lab 1","courseCode":"MLS 101","practicalTopic":"Hematology Blood Film Staining & Microscopy","batchGroup":"Group A (100L MLS)","day":"Tuesday","timeRange":"10:00 – 12:00","technologistName":"Mrs. Amina Garba","requiredPPE":["Lab Coat","Nitrile Gloves","Safety Goggles"],"equipmentRequired":"Binocular Microscopes, Giemsa Stain, Slides","status":"SCHEDULED"}'::jsonb, NOW());

  -- Restore demo tenant settings & official logo URL (publicly reachable for emails & dockets)
  UPDATE public.tenant_settings
  SET
    logo_url = 'https://demo.onecampusos.useoneid.com/onecampusos-logo.png',
    updated_at = NOW()
  WHERE college_id = 'demo';

  -- Re-seed Accredited Programmes (Departments -> Accredited Programmes & Reports -> Dossiers)
  INSERT INTO public.operational_records (id, college_id, record_kind, payload, updated_at) VALUES
  ('demo:registry.programmes:prg-demo-01', 'demo', 'registry.programmes', '{"id":"prg-demo-01","code":"CHEW","name":"Community Health Extension Worker (CHEW)","departmentCode":"CHE","departmentName":"Community Health Department","duration":"3 Years (6 Semesters)","credentialAwarded":"National Diploma (CHEW)","regulatoryBody":"CHPRBN","boardQuota":120,"studentsCount":2,"status":"Full Accreditation"}'::jsonb, NOW()),
  ('demo:registry.programmes:prg-demo-02', 'demo', 'registry.programmes', '{"id":"prg-demo-02","code":"MLT","name":"Medical Laboratory Technician (MLT)","departmentCode":"MLS","departmentName":"Medical Laboratory Science","duration":"3 Years (6 Semesters)","credentialAwarded":"National Diploma (MLT)","regulatoryBody":"MLSCN","boardQuota":100,"studentsCount":2,"status":"Full Accreditation"}'::jsonb, NOW()),
  ('demo:registry.programmes:prg-demo-03', 'demo', 'registry.programmes', '{"id":"prg-demo-03","code":"HIM","name":"Health Information Management (HIM)","departmentCode":"HIM","departmentName":"Health Information Management","duration":"2 Years (4 Semesters)","credentialAwarded":"National Diploma (HIM)","regulatoryBody":"HRORBN","boardQuota":80,"studentsCount":2,"status":"Full Accreditation"}'::jsonb, NOW());

  -- Re-seed Clinical Hospital Sites & Postings (exact AllocationRecord & PostingSite fields)
  INSERT INTO public.operational_records (id, college_id, record_kind, payload, updated_at) VALUES
  ('demo:clinical.sites:site-demo-01', 'demo', 'clinical.sites', '{"id":"site-demo-01","name":"Lagos General Hospital (Partner Site)","type":"STATE_GENERAL_HOSPITAL","location":"Marina, Lagos Island","supervisorName":"Dr. Babatunde Cole","supervisorTitle":"Chief Clinical Preceptor","supervisorPhone":"+234 800 555 0101","capacity":40,"allocatedCount":2,"activePostings":2,"accreditedUnits":["Maternal & Child Health","Outpatient Clinic","Central Lab"],"accreditedBoards":["CHPRBN","MLSCN","HRORBN"],"accreditationExpiry":"2028-12-31"}'::jsonb, NOW()),
  ('demo:clinical.allocations:cln-demo-01', 'demo', 'clinical.allocations', '{"id":"cln-demo-01","studentId":"stu-demo-01","studentName":"Zainab Abdullahi","matricNumber":"DEMO/CHE/2026/001","departmentCode":"CHE","departmentName":"Community Health Department","level":"200 Level","siteId":"site-demo-01","siteName":"Lagos General Hospital (Partner Site)","clinicalUnit":"Maternal & Child Health","rotationPeriod":"01 Nov 2026 – 20 Dec 2026 (8 Weeks)","status":"ACTIVE","feeSettled":true,"logbookStatus":"IN_PROGRESS","proceduresCompleted":18,"totalProceduresRequired":20,"supervisorScore":86,"supervisorRemarks":"Strong patient triage and immunization record accuracy.","clearanceStatus":"PROVISIONAL","clearanceGenerated":false}'::jsonb, NOW()),
  ('demo:clinical.allocations:cln-demo-02', 'demo', 'clinical.allocations', '{"id":"cln-demo-02","studentId":"stu-demo-03","studentName":"Esther Adewale","matricNumber":"DEMO/MLS/2026/003","departmentCode":"MLS","departmentName":"Medical Laboratory Science","level":"200 Level","siteId":"site-demo-01","siteName":"Lagos General Hospital (Partner Site)","clinicalUnit":"Central Lab","rotationPeriod":"01 Nov 2026 – 20 Dec 2026 (8 Weeks)","status":"COMPLETED","feeSettled":true,"logbookStatus":"COMPLETED","proceduresCompleted":20,"totalProceduresRequired":20,"supervisorScore":91,"supervisorRemarks":"Excellent hematology & biosafety compliance throughout posting.","clearanceStatus":"CERTIFIED","clearanceGenerated":true}'::jsonb, NOW());

  -- Re-seed Online Learning Materials, Practice Tests & Questions (exact QuestionItem fields)
  INSERT INTO public.operational_records (id, college_id, record_kind, payload, updated_at) VALUES
  ('demo:learning.materials:mat-demo-01', 'demo', 'learning.materials', '{"id":"mat-demo-01","title":"Primary Healthcare Field Handbook (Week 1–4)","courseCode":"CHE 101","programme":"Community Health Department","format":"PDF Lecture Notes","author":"Dr. Chidi Okonkwo","uploadedDate":"2026-11-10","fileSize":"2.4 MB","downloads":28,"summary":"Core primary healthcare principles, community mobilization steps, and immunization schedules."}'::jsonb, NOW()),
  ('demo:learning.materials:mat-demo-02', 'demo', 'learning.materials', '{"id":"mat-demo-02","title":"Hematology Lab Safety & Staining Manual","courseCode":"MLS 101","programme":"Medical Laboratory Science","format":"Laboratory Manual","author":"Mrs. Amina Garba","uploadedDate":"2026-11-14","fileSize":"3.1 MB","downloads":19,"summary":"Standard operating procedures for blood film preparation, staining, and biosafety."}'::jsonb, NOW()),
  ('demo:learning.tests:tst-demo-01', 'demo', 'learning.tests', '{"id":"tst-demo-01","title":"CHE 101 Primary Healthcare Practice CBT","courseCode":"CHE 101","programme":"Community Health Department","durationMinutes":30,"passMarkPercentage":50,"passMarkPercent":50,"totalQuestions":2,"questionCount":2,"status":"ACTIVE","attempts":2}'::jsonb, NOW()),
  ('demo:learning.questions:q-demo-01', 'demo', 'learning.questions', '{"id":"q-demo-01","courseCode":"CHE 101","questionText":"Which agency coordinates routine childhood immunization programmes in Nigeria?","options":["NPHCDA","NAFDAC","FRSC","NEMA"],"correctOptionIndex":0,"difficulty":"FOUNDATION","author":"Dr. Chidi Okonkwo","explanation":"The National Primary Health Care Development Agency (NPHCDA) leads routine immunization."}'::jsonb, NOW()),
  ('demo:learning.questions:q-demo-02', 'demo', 'learning.questions', '{"id":"q-demo-02","courseCode":"MLS 101","questionText":"Which anticoagulant is standard for Full Blood Count (FBC) hematology tubes?","options":["EDTA","Sodium Fluoride","Plain Clot Activator","Heparin Gel"],"correctOptionIndex":0,"difficulty":"INTERMEDIATE","author":"Mrs. Amina Garba","explanation":"EDTA preserves cellular morphology for accurate FBC analysis."}'::jsonb, NOW());

  -- Re-seed Attendance Roster (non-zero sessions so Attendance & Exam Clearance show real percentages)
  INSERT INTO public.operational_records (id, college_id, record_kind, payload, updated_at) VALUES
  ('demo:attendance.roster:att-demo-01', 'demo', 'attendance.roster', '{"id":"att-demo-01","matricNumber":"DEMO/CHE/2026/001","fullName":"Zainab Abdullahi","departmentCode":"CHE","programme":"Community Health Extension Worker (CHEW)","level":"200 Level","courseCode":"CHE 201","attendedSessions":11,"totalSessions":12,"todayStatus":"PRESENT","bursaryStatus":"CLEARED","waiverGranted":false}'::jsonb, NOW()),
  ('demo:attendance.roster:att-demo-02', 'demo', 'attendance.roster', '{"id":"att-demo-02","matricNumber":"DEMO/CHE/2026/002","fullName":"Samuel Okafor","departmentCode":"CHE","programme":"Community Health Extension Worker (CHEW)","level":"100 Level","courseCode":"CHE 101","attendedSessions":10,"totalSessions":12,"todayStatus":"PRESENT","bursaryStatus":"CLEARED","waiverGranted":false}'::jsonb, NOW()),
  ('demo:attendance.roster:att-demo-03', 'demo', 'attendance.roster', '{"id":"att-demo-03","matricNumber":"DEMO/MLS/2026/003","fullName":"Esther Adewale","departmentCode":"MLS","programme":"Medical Laboratory Technician (MLT)","level":"200 Level","courseCode":"MLS 101","attendedSessions":12,"totalSessions":12,"todayStatus":"PRESENT","bursaryStatus":"CLEARED","waiverGranted":false}'::jsonb, NOW()),
  ('demo:attendance.roster:att-demo-04', 'demo', 'attendance.roster', '{"id":"att-demo-04","matricNumber":"DEMO/MLS/2026/004","fullName":"Ibrahim Musa","departmentCode":"MLS","programme":"Medical Laboratory Technician (MLT)","level":"100 Level","courseCode":"MLS 101","attendedSessions":8,"totalSessions":12,"todayStatus":"ABSENT","bursaryStatus":"PARTIAL","waiverGranted":false}'::jsonb, NOW());

  -- Re-seed Hostel Allocations & Maintenance
  INSERT INTO public.operational_records (id, college_id, record_kind, payload, updated_at) VALUES
  ('demo:hostels.allocations:alc-demo-01', 'demo', 'hostels.allocations', '{"id":"alc-demo-01","allocationRef":"HST-DEMO-001","studentName":"Zainab Abdullahi","matricNo":"DEMO/CHE/2026/001","gender":"FEMALE","department":"Community Health Department","level":"200 Level","blockCode":"UFH","blockName":"Unity Female Hall","roomCode":"UFH-101","bedSlot":"Bed A","keyTag":"KEY-UFH-101A","session":"2026/2027 Academic Session","bursaryClearance":"CLEARED","feeAmountKobo":6500000,"allocationDate":"2026-10-20","status":"ACTIVE","wardenNotes":"Keys issued and room inventory verified."}'::jsonb, NOW()),
  ('demo:hostels.allocations:alc-demo-02', 'demo', 'hostels.allocations', '{"id":"alc-demo-02","allocationRef":"HST-DEMO-002","studentName":"Samuel Okafor","matricNo":"DEMO/CHE/2026/002","gender":"MALE","department":"Community Health Department","level":"100 Level","blockCode":"EMH","blockName":"Emerald Male Hall","roomCode":"EMH-101","bedSlot":"Bed A","keyTag":"KEY-EMH-101A","session":"2026/2027 Academic Session","bursaryClearance":"CLEARED","feeAmountKobo":6500000,"allocationDate":"2026-10-21","status":"ACTIVE","wardenNotes":"Checked in cleanly."}'::jsonb, NOW()),
  ('demo:hostels.maintenance:mnt-demo-01', 'demo', 'hostels.maintenance', '{"id":"mnt-demo-01","ticketNumber":"MNT-DEMO-001","blockName":"Unity Female Hall","roomCode":"UFH-101","category":"Electrical","description":"Replace study lamp switch on Bed B wall socket.","severity":"NORMAL","reportedDate":"2026-12-01","reportedBy":"Hall Warden","assignedArtisan":"Campus Works Team","status":"IN_PROGRESS","resolutionNotes":"Replacement switch issued from central store."}'::jsonb, NOW());

  -- Re-seed Communications Circulars & Broadcasts (exact BroadcastBatch fields)
  INSERT INTO public.operational_records (id, college_id, record_kind, payload, updated_at) VALUES
  ('demo:comms.notices:ntc-demo-01', 'demo', 'comms.notices', '{"id":"ntc-demo-01","memoRef":"DEMO/REG/2026/001","title":"First Semester Continuous Assessment Schedule","category":"Academic Calendar","targetAudience":"All Registered Students & Faculty","publishedDate":"2026-12-01","signedBy":"Office of the Registrar","bodyContent":"All 100L and 200L students are reminded that First Semester Continuous Assessment tests begin next Monday. Please verify your course registration and attendance clearance on your portal.","pinned":true,"showOnPublicPortal":true,"viewsCount":42}'::jsonb, NOW()),
  ('demo:comms.broadcasts:brd-demo-01', 'demo', 'comms.broadcasts', '{"id":"brd-demo-01","batchRef":"BRD-DEMO-001","title":"Tuition Fee Clearance Reminder","audience":"ALL_REGISTERED_STUDENTS","channel":"EMAIL_ONLY","recipientCount":6,"deliveredCount":6,"deliveryRate":"100%","costKobo":0,"status":"DELIVERED","dispatchedAt":"2026-12-02 09:30","dispatchedBy":"Mrs. Grace Eze","sentBy":"Mrs. Grace Eze"}'::jsonb, NOW());

  -- Re-seed Staff Leave Request (human-readable leave type)
  INSERT INTO public.operational_records (id, college_id, record_kind, payload, updated_at) VALUES
  ('demo:staff.leaves:lv-demo-01', 'demo', 'staff.leaves', '{"id":"lv-demo-01","staffId":"DEMO/ACAD/0003","staffName":"Mr. Tunde Balogun","departmentName":"Health Information Management","leaveType":"Conference & Study Leave","startDate":"2026-12-15","endDate":"2026-12-18","durationDays":4,"days":4,"reason":"Annual Health Information Professionals Conference","reliefOfficer":"Dr. Chidi Okonkwo","status":"PENDING"}'::jsonb, NOW());

  -- Re-seed Sample Support Ticket
  INSERT INTO public.support_tickets (id, ticket_number, college_id, user_id, user_name, user_role, user_email, department, category, priority, status, subject, message, created_at, updated_at)
  VALUES (
    'tkt-demo-01', 'SUP-DEMO-001', 'demo', 'stu-demo-04', 'Ibrahim Musa', 'STU',
    'ibrahim.musa@demo.onecampusos.com', 'Medical Laboratory Science', 'TUITION_FEES',
    'NORMAL', 'OPEN', 'Second Installment Payment Confirmation',
    'Hello Bursary Office, I paid my first tuition installment and would like to confirm the deadline for the second installment.',
    NOW() - INTERVAL '1 day', NOW() - INTERVAL '1 day'
  );

  RETURN jsonb_build_object('reset', true, 'collegeId', 'demo', 'timestamp', NOW());
END;
$$;

REVOKE ALL ON FUNCTION public.reset_demo_sandbox() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reset_demo_sandbox() TO service_role;
