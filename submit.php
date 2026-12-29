<?php
/**
 * Online Registration Form Handler (No Database)
 * ------------------------------------------------
 * Validates all form fields and uploaded photo on the server,
 * sanitises output using htmlspecialchars(), and returns a JSON response.
 */

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

/**
 * Helper to emit a JSON response and terminate execution.
 */
function sendJsonResponse(int $statusCode, array $payload): void
{
    http_response_code($statusCode);
    echo json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

/**
 * Helper to sanitise string values before returning them for display.
 */
function sanitiseOutput(string $value): string
{
    return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/**
 * Helper to measure string length safely with or without mbstring.
 */
function textLength(string $value): int
{
    return function_exists('mb_strlen') ? mb_strlen($value, 'UTF-8') : strlen($value);
}

// 1. Allow POST requests only
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    sendJsonResponse(405, [
        'success' => false,
        'message' => 'Method not allowed. Please submit the form via POST.'
    ]);
}

// 2. Catch oversized payloads discarded by PHP's post_max_size limit
if (empty($_POST) && empty($_FILES) && (int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 0) {
    sendJsonResponse(413, [
        'success' => false,
        'message' => 'Uploaded payload is too large. Keep your photo under 2 MB.'
    ]);
}

// Allowed options (must match index.html)
$allowedGenders = ['Male', 'Female', 'Other'];
$allowedCourses = [
    'B.Tech in Computer Science',
    'B.Sc. in Data Science & AI',
    'Bachelor of Computer Applications (BCA)',
    'Master of Computer Applications (MCA)',
    'MBA in Technology Management',
    'B.Des in UI/UX Design',
];
$allowedSkills = [
    'HTML & CSS',
    'JavaScript',
    'Python',
    'Java',
    'PHP',
    'SQL',
    'UI/UX Design',
    'Communication',
];

// 3. Collect and trim input fields
$fullName      = trim((string) ($_POST['fullName'] ?? ''));
$email         = trim((string) ($_POST['email'] ?? ''));
$phone         = trim((string) ($_POST['phone'] ?? ''));
$dob           = trim((string) ($_POST['dob'] ?? ''));
$gender        = trim((string) ($_POST['gender'] ?? ''));
$address       = trim((string) ($_POST['address'] ?? ''));
$course        = trim((string) ($_POST['course'] ?? ''));
$qualification = trim((string) ($_POST['qualification'] ?? ''));
$skillsInput   = $_POST['skills'] ?? [];
$termsAccepted = isset($_POST['terms']) && in_array((string) $_POST['terms'], ['1', 'on', 'true'], true);

$errors = [];

// 4. Server-side validation for every field
if ($fullName === '') {
    $errors['fullName'] = 'Full name is required.';
} elseif (textLength($fullName) < 2 || textLength($fullName) > 100) {
    $errors['fullName'] = 'Full name must be between 2 and 100 characters.';
} elseif (!preg_match("/^[a-zA-Z\s.'-]+$/u", $fullName)) {
    $errors['fullName'] = 'Use letters, spaces, dots, hyphens, or apostrophes only.';
}

if ($email === '') {
    $errors['email'] = 'Email address is required.';
} elseif (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    $errors['email'] = 'Enter a valid email address.';
}

$normalizedPhone = preg_replace('/[\s()-]/', '', $phone) ?? '';
if ($phone === '') {
    $errors['phone'] = 'Phone number is required.';
} elseif (!preg_match('/^\+?\d{10,15}$/', $normalizedPhone)) {
    $errors['phone'] = 'Enter a valid phone number (10 to 15 digits).';
}

if ($dob === '') {
    $errors['dob'] = 'Date of birth is required.';
} else {
    $dobObj = DateTime::createFromFormat('Y-m-d', $dob);
    $today  = new DateTime('today');
    if (!$dobObj || $dobObj->format('Y-m-d') !== $dob || $dobObj > $today) {
        $errors['dob'] = 'Enter a valid date of birth in the past.';
    } else {
        $age = $dobObj->diff($today)->y;
        if ($age < 15 || $age > 100) {
            $errors['dob'] = 'Applicant age must be between 15 and 100 years.';
        }
    }
}

if (!in_array($gender, $allowedGenders, true)) {
    $errors['gender'] = 'Please select a valid gender option.';
}

if ($address === '') {
    $errors['address'] = 'Residential address is required.';
} elseif (textLength($address) < 10 || textLength($address) > 500) {
    $errors['address'] = 'Address must be between 10 and 500 characters.';
}

if (!in_array($course, $allowedCourses, true)) {
    $errors['course'] = 'Please select a valid course.';
}

if ($qualification === '') {
    $errors['qualification'] = 'Highest qualification is required.';
} elseif (textLength($qualification) < 2 || textLength($qualification) > 120) {
    $errors['qualification'] = 'Qualification must be between 2 and 120 characters.';
}

$selectedSkills = [];
if (is_array($skillsInput)) {
    foreach ($skillsInput as $skill) {
        $skillStr = trim((string) $skill);
        if (in_array($skillStr, $allowedSkills, true)) {
            $selectedSkills[] = $skillStr;
        }
    }
}
$selectedSkills = array_values(array_unique($selectedSkills));
if (count($selectedSkills) === 0) {
    $errors['skills'] = 'Select at least one skill.';
}

if (!$termsAccepted) {
    $errors['terms'] = 'You must confirm and accept the Terms & Conditions.';
}

// 5. Photo upload validation (JPG/PNG, max 2 MB)
$photoDataUri = '';
$maxPhotoBytes = 2 * 1024 * 1024; // 2 MB

if (!isset($_FILES['photo']) || $_FILES['photo']['error'] === UPLOAD_ERR_NO_FILE) {
    $errors['photo'] = 'Please upload a JPG or PNG photo (max 2 MB).';
} else {
    $uploadError = $_FILES['photo']['error'];
    if ($uploadError === UPLOAD_ERR_INI_SIZE || $uploadError === UPLOAD_ERR_FORM_SIZE) {
        $errors['photo'] = 'Photo size must not exceed 2 MB.';
    } elseif ($uploadError !== UPLOAD_ERR_OK) {
        $errors['photo'] = 'Photo upload failed. Please try again.';
    } else {
        $tmpPath  = $_FILES['photo']['tmp_name'];
        $fileSize = (int) $_FILES['photo']['size'];

        if ($fileSize <= 0 || $fileSize > $maxPhotoBytes) {
            $errors['photo'] = 'Photo size must be between 1 byte and 2 MB.';
        } elseif (!is_uploaded_file($tmpPath)) {
            $errors['photo'] = 'Invalid file upload.';
        } else {
            // Inspect real MIME type and image header rather than trusting file extension
            $detectedMime = '';
            if (function_exists('finfo_open')) {
                $finfo = finfo_open(FILEINFO_MIME_TYPE);
                if ($finfo !== false) {
                    $detectedMime = (string) finfo_file($finfo, $tmpPath);
                    unset($finfo);
                }
            }
            $imageInfo = @getimagesize($tmpPath);
            if ($detectedMime === '' && is_array($imageInfo) && isset($imageInfo['mime'])) {
                $detectedMime = (string) $imageInfo['mime'];
            }

            $allowedMimes = ['image/jpeg', 'image/png'];
            if (!in_array($detectedMime, $allowedMimes, true) || $imageInfo === false) {
                $errors['photo'] = 'Invalid image file. Only genuine JPG and PNG files are allowed.';
            } else {
                // Encode image as Base64 Data URI so no server storage or database is required
                $rawBytes = file_get_contents($tmpPath);
                if ($rawBytes === false) {
                    $errors['photo'] = 'Unable to read uploaded photo.';
                } else {
                    $photoDataUri = 'data:' . $detectedMime . ';base64,' . base64_encode($rawBytes);
                }
            }
        }
    }
}

// 6. Return validation errors if any exist
if (!empty($errors)) {
    sendJsonResponse(422, [
        'success' => false,
        'message' => 'Please review the highlighted fields and try again.',
        'errors'  => $errors,
    ]);
}

// 7. Generate Application ID & formatted date, then return sanitised output
$applicationId = 'REG-' . date('Y') . '-' . strtoupper(bin2hex(random_bytes(3)));
$submittedAt   = date('d M Y, h:i A T');
$formattedDob  = DateTime::createFromFormat('Y-m-d', $dob)->format('d M Y');

$sanitisedSkills = array_map('sanitiseOutput', $selectedSkills);

sendJsonResponse(200, [
    'success'       => true,
    'applicationId' => sanitiseOutput($applicationId),
    'submittedAt'   => sanitiseOutput($submittedAt),
    'data'          => [
        'fullName'      => sanitiseOutput($fullName),
        'email'         => sanitiseOutput($email),
        'phone'         => sanitiseOutput($phone),
        'dob'           => sanitiseOutput($formattedDob),
        'gender'        => sanitiseOutput($gender),
        'address'       => sanitiseOutput($address),
        'course'        => sanitiseOutput($course),
        'qualification' => sanitiseOutput($qualification),
        'skills'        => $sanitisedSkills,
        'photoDataUri'  => $photoDataUri,
    ],
]);
