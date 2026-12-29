$(document).ready(function () {
  "use strict";

  // Application state
  let currentStep = 1;
  const totalSteps = 3;
  let selectedPhotoDataUrl = "";
  const MAX_PHOTO_BYTES = 2 * 1024 * 1024; // 2 MB
  const ALLOWED_PHOTO_TYPES = ["image/jpeg", "image/png"];

  // Map each field name to its step number (for navigating to server-side errors)
  const fieldStepMap = {
    fullName: 1,
    email: 1,
    phone: 1,
    dob: 1,
    gender: 1,
    address: 1,
    course: 2,
    qualification: 2,
    skills: 2,
    photo: 2,
    terms: 3
  };

  /**
   * Safely decodes HTML entities produced by PHP's htmlspecialchars()
   * so text can be inserted with jQuery .text() without double-escaping
   * characters like '&' or '\'' while staying 100% immune to XSS.
   */
  function decodeEntities(encodedText) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(String(encodedText || ""), "text/html");
    return doc.documentElement.textContent || "";
  }

  /**
   * Updates floating-label helper class for selects and filled inputs.
   */
  function syncFloatingState($el) {
    const $group = $el.closest(".floating-group");
    if (!$group.length) return;
    const hasValue = String($el.val() || "").trim().length > 0;
    $group.toggleClass("has-value", hasValue);
  }

  /**
   * Displays or clears an inline error message for a given field.
   */
  function setFieldError(fieldName, message) {
    const $errorEl = $("#" + fieldName + "-error");
    const $group = $errorEl.closest(".form-group");
    const $input = $('[name="' + fieldName + '"], [name="' + fieldName + '[]"]');

    if (message) {
      $errorEl.text(message);
      $group.addClass("is-invalid");
      $input.attr("aria-invalid", "true");
    } else {
      $errorEl.text("");
      $group.removeClass("is-invalid");
      $input.removeAttr("aria-invalid");
    }
  }

  /**
   * Validates an individual field and updates its inline error message.
   * Returns true when valid, false otherwise.
   */
  function validateField(fieldName) {
    let error = "";

    switch (fieldName) {
      case "fullName": {
        const val = $.trim($("#fullName").val());
        if (!val) {
          error = "Full name is required.";
        } else if (val.length < 2) {
          error = "Full name must be at least 2 characters.";
        } else if (!/^[a-zA-Z\s.'-]+$/.test(val)) {
          error = "Use letters, spaces, dots, hyphens, or apostrophes only.";
        }
        break;
      }

      case "email": {
        const val = $.trim($("#email").val());
        if (!val) {
          error = "Email address is required.";
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val)) {
          error = "Enter a valid email address (e.g., name@example.com).";
        }
        break;
      }

      case "phone": {
        const raw = $.trim($("#phone").val());
        const normalized = raw.replace(/[\s()-]/g, "");
        if (!raw) {
          error = "Phone number is required.";
        } else if (!/^\+?\d{10,15}$/.test(normalized)) {
          error = "Enter a valid phone number (10 to 15 digits).";
        }
        break;
      }

      case "dob": {
        const val = $("#dob").val();
        if (!val) {
          error = "Date of birth is required.";
        } else {
          const dobDate = new Date(val + "T00:00:00");
          const today = new Date();
          if (Number.isNaN(dobDate.getTime()) || dobDate > today) {
            error = "Enter a valid date of birth in the past.";
          } else {
            let age = today.getFullYear() - dobDate.getFullYear();
            const monthDiff = today.getMonth() - dobDate.getMonth();
            if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dobDate.getDate())) {
              age--;
            }
            if (age < 15 || age > 100) {
              error = "Applicant age must be between 15 and 100 years.";
            }
          }
        }
        break;
      }

      case "gender": {
        if (!$('input[name="gender"]:checked').length) {
          error = "Please select your gender.";
        }
        break;
      }

      case "address": {
        const val = $.trim($("#address").val());
        if (!val) {
          error = "Residential address is required.";
        } else if (val.length < 10) {
          error = "Please provide a complete address (at least 10 characters).";
        }
        break;
      }

      case "course": {
        if (!$("#course").val()) {
          error = "Please select a preferred course.";
        }
        break;
      }

      case "qualification": {
        const val = $.trim($("#qualification").val());
        if (!val) {
          error = "Highest qualification is required.";
        } else if (val.length < 2) {
          error = "Qualification must be at least 2 characters.";
        }
        break;
      }

      case "skills": {
        if (!$('input[name="skills[]"]:checked').length) {
          error = "Select at least one skill.";
        }
        break;
      }

      case "photo": {
        const fileInput = $("#photo")[0];
        const file = fileInput && fileInput.files ? fileInput.files[0] : null;
        if (!file) {
          error = "Please upload a JPG or PNG photo (max 2 MB).";
        } else {
          const validExt = /\.(jpe?g|png)$/i.test(file.name);
          const validMime = ALLOWED_PHOTO_TYPES.includes(file.type);
          if (!validMime && !validExt) {
            error = "Only JPG and PNG image files are allowed.";
          } else if (file.size > MAX_PHOTO_BYTES) {
            error = "Photo size must not exceed 2 MB.";
          }
        }
        break;
      }

      case "terms": {
        if (!$("#terms").is(":checked")) {
          error = "You must confirm and accept the Terms & Conditions.";
        }
        break;
      }
    }

    setFieldError(fieldName, error);
    return error === "";
  }

  /**
   * Validates every field belonging to the specified step.
   */
  function validateStep(step) {
    const stepFields = Object.keys(fieldStepMap).filter(
      (field) => fieldStepMap[field] === step
    );
    let isValid = true;
    let firstInvalidField = null;

    stepFields.forEach((field) => {
      if (!validateField(field)) {
        isValid = false;
        if (!firstInvalidField) firstInvalidField = field;
      }
    });

    if (!isValid && firstInvalidField) {
      const $target = $('[name="' + firstInvalidField + '"], [name="' + firstInvalidField + '[]"]').first();
      if ($target.length) $target.focus();
    }

    return isValid;
  }

  /**
   * Populates the Step 3 Review card from current form values.
   */
  function populateReview() {
    $("#rev-fullName").text($.trim($("#fullName").val()) || "-");
    $("#rev-email").text($.trim($("#email").val()) || "-");
    $("#rev-phone").text($.trim($("#phone").val()) || "-");
    $("#rev-dob").text($("#dob").val() || "-");
    $("#rev-gender").text($('input[name="gender"]:checked').val() || "-");
    $("#rev-address").text($.trim($("#address").val()) || "-");
    $("#rev-course").text($("#course").val() || "-");
    $("#rev-qualification").text($.trim($("#qualification").val()) || "-");

    const selectedSkills = $('input[name="skills[]"]:checked')
      .map(function () {
        return $(this).val();
      })
      .get();
    const $revSkills = $("#rev-skills").empty();
    if (selectedSkills.length) {
      selectedSkills.forEach(function (skill) {
        $("<span>").addClass("skill-badge").text(skill).appendTo($revSkills);
      });
    } else {
      $revSkills.text("-");
    }

    if (selectedPhotoDataUrl) {
      $("#rev-photo").attr("src", selectedPhotoDataUrl).show();
    } else {
      $("#rev-photo").hide();
    }
  }

  /**
   * Switches the active form step and updates progress bar & buttons.
   */
  function showStep(step) {
    currentStep = Math.max(1, Math.min(totalSteps, step));

    $(".form-step").removeClass("active");
    $('.form-step[data-step="' + currentStep + '"]').addClass("active");

    // Update step indicators
    $(".step-item").each(function () {
      const itemStep = Number($(this).data("step"));
      $(this)
        .toggleClass("active", itemStep === currentStep)
        .toggleClass("completed", itemStep < currentStep);

      if (itemStep === currentStep) {
        $(this).attr("aria-current", "step");
      } else {
        $(this).removeAttr("aria-current");
      }
    });

    // Update progress fill bar (0%, 50%, 100%)
    const percent = ((currentStep - 1) / (totalSteps - 1)) * 100;
    $("#progress-fill").css("width", percent + "%");

    // Toggle footer navigation buttons
    $("#prev-btn").prop("hidden", currentStep === 1);
    $("#next-btn").prop("hidden", currentStep === totalSteps);
    $("#submit-btn").prop("hidden", currentStep !== totalSteps);

    if (currentStep === 3) {
      populateReview();
    }
  }

  /**
   * Displays a top-level alert banner message.
   */
  function showFormAlert(message) {
    if (!message) {
      $("#form-alert").prop("hidden", true).text("");
    } else {
      $("#form-alert").text(message).prop("hidden", false);
    }
  }

  /**
   * Clears uploaded photo preview UI.
   */
  function resetPhotoPreview() {
    selectedPhotoDataUrl = "";
    $("#photo-preview-img").attr("src", "");
    $("#photo-file-name").text("");
    $("#photo-file-size").text("");
    $("#upload-preview").prop("hidden", true);
    $("#upload-placeholder").prop("hidden", false);
  }

  /**
   * Resets the entire form, clears errors and previews, and returns to Step 1.
   */
  function resetApplicationForm() {
    $("#registration-form")[0].reset();
    $(".floating-input").each(function () {
      syncFloatingState($(this));
    });
    Object.keys(fieldStepMap).forEach((field) => setFieldError(field, ""));
    showFormAlert("");
    resetPhotoPreview();
    showStep(1);
  }

  // ==================== EVENT LISTENERS ====================

  // Real-time floating label & inline validation for text/select/date/textarea inputs
  $("#fullName, #email, #phone, #dob, #address, #course, #qualification").on("input change blur", function (e) {
    syncFloatingState($(this));
    if (e.type === "blur" || $(this).closest(".form-group").hasClass("is-invalid")) {
      validateField($(this).attr("name"));
    }
  });

  // Radio, checkbox, and terms validation on change
  $('input[name="gender"]').on("change", () => validateField("gender"));
  $('input[name="skills[]"]').on("change", () => validateField("skills"));
  $("#terms").on("change", () => validateField("terms"));

  // Photo upload preview & validation
  $("#photo").on("change", function () {
    const file = this.files && this.files[0] ? this.files[0] : null;
    if (!file) {
      resetPhotoPreview();
      validateField("photo");
      return;
    }

    const isValid = validateField("photo");
    if (!isValid) {
      resetPhotoPreview();
      return;
    }

    const reader = new FileReader();
    reader.onload = function (event) {
      selectedPhotoDataUrl = event.target.result;
      $("#photo-preview-img").attr("src", selectedPhotoDataUrl);
      $("#photo-file-name").text(file.name);
      $("#photo-file-size").text((file.size / 1024).toFixed(1) + " KB");
      $("#upload-placeholder").prop("hidden", true);
      $("#upload-preview").prop("hidden", false);
    };
    reader.readAsDataURL(file);
  });

  // Drag-and-drop highlight & file drop support for photo upload box
  $("#upload-box")
    .on("dragover dragenter", function (e) {
      e.preventDefault();
      e.stopPropagation();
      $(this).addClass("is-dragover");
    })
    .on("dragleave drop", function (e) {
      e.preventDefault();
      e.stopPropagation();
      $(this).removeClass("is-dragover");
    })
    .on("drop", function (e) {
      const files = e.originalEvent.dataTransfer && e.originalEvent.dataTransfer.files;
      if (files && files.length) {
        const dt = new DataTransfer();
        dt.items.add(files[0]);
        $("#photo")[0].files = dt.files;
        $("#photo").trigger("change");
      }
    });

  // Step navigation buttons
  $("#next-btn").on("click", function () {
    showFormAlert("");
    if (validateStep(currentStep)) {
      showStep(currentStep + 1);
    }
  });

  $("#prev-btn").on("click", function () {
    showFormAlert("");
    showStep(currentStep - 1);
  });

  // Clickable step indicators & Review "Edit" links
  $(".step-trigger").on("click", function () {
    const targetStep = Number($(this).data("target-step"));
    if (targetStep === currentStep) return;

    if (targetStep < currentStep) {
      showStep(targetStep);
    } else {
      // Validate each step sequentially before jumping forward
      for (let s = currentStep; s < targetStep; s++) {
        if (!validateStep(s)) {
          showStep(s);
          return;
        }
      }
      showStep(targetStep);
    }
  });

  $(".edit-link").on("click", function () {
    showStep(Number($(this).data("goto-step")));
  });

  // Form Reset button
  $("#reset-btn").on("click", function (e) {
    e.preventDefault();
    resetApplicationForm();
  });

  // AJAX Form Submission
  $("#registration-form").on("submit", function (e) {
    e.preventDefault();
    showFormAlert("");

    // Validate all steps before sending request
    for (let step = 1; step <= totalSteps; step++) {
      if (!validateStep(step)) {
        showStep(step);
        return;
      }
    }

    const formData = new FormData(this);
    const $submitBtn = $("#submit-btn");

    // Set loading state
    $submitBtn.prop("disabled", true).addClass("is-loading");
    $submitBtn.find(".btn-text").text("Submitting...");

    $.ajax({
      url: "submit.php",
      type: "POST",
      data: formData,
      processData: false,
      contentType: false,
      dataType: "json"
    })
      .done(function (response) {
        if (!response || !response.success) {
          showFormAlert((response && response.message) || "Submission failed. Please try again.");
          return;
        }

        // Populate Summary Card with PHP-sanitized data
        const data = response.data || {};
        $("#summary-app-id").text(decodeEntities(response.applicationId));
        $("#summary-date").text(decodeEntities(response.submittedAt));

        $("#sum-fullName").text(decodeEntities(data.fullName));
        $("#sum-email").text(decodeEntities(data.email));
        $("#sum-phone").text(decodeEntities(data.phone));
        $("#sum-dob").text(decodeEntities(data.dob));
        $("#sum-gender").text(decodeEntities(data.gender));
        $("#sum-address").text(decodeEntities(data.address));
        $("#sum-course").text(decodeEntities(data.course));
        $("#sum-qualification").text(decodeEntities(data.qualification));

        // Render skills safely as badge elements
        const $skillsContainer = $("#sum-skills").empty();
        (data.skills || []).forEach(function (skill) {
          $("<span>")
            .addClass("skill-badge")
            .text(decodeEntities(skill))
            .appendTo($skillsContainer);
        });

        $("#summary-photo").attr("src", data.photoDataUri || "");

        // Hide form & progress header, then show summary card
        $("#registration-form, #progress-header, #form-alert").prop("hidden", true).hide();
        $("#summary-section").prop("hidden", false).show();
        window.scrollTo({ top: 0, behavior: "smooth" });
      })
      .fail(function (xhr) {
        const resp = xhr.responseJSON;
        if (resp && resp.errors) {
          let firstErrorStep = null;
          Object.keys(resp.errors).forEach(function (field) {
            setFieldError(field, resp.errors[field]);
            const step = fieldStepMap[field];
            if (step && (firstErrorStep === null || step < firstErrorStep)) {
              firstErrorStep = step;
            }
          });
          if (firstErrorStep !== null) {
            showStep(firstErrorStep);
          }
          showFormAlert(resp.message || "Please fix the highlighted errors.");
        } else {
          showFormAlert(
            "Unable to reach submit.php. Please ensure the app is running on a PHP server (XAMPP or Docker)."
          );
        }
      })
      .always(function () {
        $submitBtn.prop("disabled", false).removeClass("is-loading");
        $submitBtn.find(".btn-text").text("Submit Application");
      });
  });

  // Summary Print & New Application buttons
  $("#print-btn").on("click", function () {
    window.print();
  });

  $("#new-app-btn").on("click", function () {
    $("#summary-section").prop("hidden", true).hide();
    $("#progress-header, #registration-form").prop("hidden", false).show();
    resetApplicationForm();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  // Initialize first step
  showStep(1);
});
