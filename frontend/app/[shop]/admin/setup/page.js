"use client";


import { ShopMessage, useShopMessages } from "../../../components/ShopLanguage";


import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";


const WEEKDAY_NAMES = {
  0: "Monday",
  1: "Tuesday",
  2: "Wednesday",
  3: "Thursday",
  4: "Friday",
  5: "Saturday",
  6: "Sunday",
};

const WEEKDAY_MAP = {
  Monday: 0,
  Tuesday: 1,
  Wednesday: 2,
  Thursday: 3,
  Friday: 4,
  Saturday: 5,
  Sunday: 6,
};

const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

export default function SetupPage() {
  const t = useShopMessages();
  const params = useParams();
  const router = useRouter();
  const shopSlug = params.shop;

  const [accessChecked, setAccessChecked] = useState(false);
  const [ownerAuthorized, setOwnerAuthorized] = useState(false);

  const [barbers, setBarbers] = useState([]);
  const [services, setServices] = useState([]);
  const [serviceCatalog, setServiceCatalog] = useState([]);
  const [blockedTimes, setBlockedTimes] = useState([]);
  const [availabilityRules, setAvailabilityRules] = useState([]);

  const [shopAvailabilityRules, setShopAvailabilityRules] =
    useState([]);
  const [shopBlockedTimes, setShopBlockedTimes] = useState([]);

  const [selectedBarberId, setSelectedBarberId] = useState("");

  const [serviceName, setServiceName] = useState("");
  const [serviceDuration, setServiceDuration] = useState("30");
  const [servicePrice, setServicePrice] = useState("");

  const [editingServiceId, setEditingServiceId] = useState("");
  const [editedServiceName, setEditedServiceName] = useState("");
  const [editedServiceDuration, setEditedServiceDuration] =
    useState("");
  const [editedServicePrice, setEditedServicePrice] = useState("");

  const [availabilityDay, setAvailabilityDay] = useState("Monday");
  const [availabilityStart, setAvailabilityStart] = useState("09:00");
  const [availabilityEnd, setAvailabilityEnd] = useState("17:00");

  const [blockReasonInput, setBlockReason] = useState(null);
  const blockReason = blockReasonInput ?? t("Lunch");
  const [blockStart, setBlockStart] = useState("");
  const [blockEnd, setBlockEnd] = useState("");

  const [fullDayDate, setFullDayDate] = useState(
    new Date().toISOString().slice(0, 10)
  );

  /*
   * Shop-wide hours
   */
  const [shopHoursDay, setShopHoursDay] = useState("Monday");
  const [shopHoursStart, setShopHoursStart] = useState("09:00");
  const [shopHoursEnd, setShopHoursEnd] = useState("17:00");

  /*
   * One-time shop-wide time block
   */
  const [shopBlockReasonInput, setShopBlockReason] = useState(null);
  const shopBlockReason = shopBlockReasonInput ?? t("Closed");
  const [shopBlockStart, setShopBlockStart] = useState("");
  const [shopBlockEnd, setShopBlockEnd] = useState("");

  /*
   * One-time full-day shop closure
   */
  const [shopClosureDate, setShopClosureDate] = useState(
    new Date().toISOString().slice(0, 10)
  );

  const [shopClosureReasonInput, setShopClosureReason] = useState(null);
  const shopClosureReason = shopClosureReasonInput ?? t("Closed");

  /*
   * Recurring shop-wide block
   */
  const [recurringReasonInput, setRecurringReason] = useState(null);
  const recurringReason = recurringReasonInput ?? t("Lunch");

  const [recurringStartDate, setRecurringStartDate] = useState(
    new Date().toISOString().slice(0, 10)
  );

  const [recurringEndDate, setRecurringEndDate] = useState(
    new Date().toISOString().slice(0, 10)
  );

  const [recurringStartTime, setRecurringStartTime] =
    useState("12:00");

  const [recurringEndTime, setRecurringEndTime] =
    useState("13:00");

  const [recurringWeekdays, setRecurringWeekdays] = useState([
    0,
    1,
    2,
    3,
    4,
  ]);

  const [message, setMessage] = useState("");

  const [staffAppointmentPermission, setStaffAppointmentPermission] =
    useState(false);

  const [staffAppointmentPermissionLoaded, setStaffAppointmentPermissionLoaded] =
    useState(false);

  const [savingStaffAppointmentPermission, setSavingStaffAppointmentPermission] =
    useState(false);

  const [startInterval, setStartInterval] = useState(null);
  const [savingStartInterval, setSavingStartInterval] = useState(false);

  async function loadStartInterval() {
    try {
      const response = await fetch(
        `/api/shops/${encodeURIComponent(shopSlug)}/appointment-start-interval`,
        { cache: "no-store" },
      );
      if (!response.ok) throw new Error();
      const data = await response.json();
      setStartInterval(data.appointment_start_interval);
    } catch {
      setMessage(t("Could not load appointment start times."));
    }
  }

  async function saveStartInterval(value) {
    setSavingStartInterval(true);
    setMessage("");
    try {
      const response = await fetch(
        `/api/shops/${encodeURIComponent(shopSlug)}/appointment-start-interval`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ appointment_start_interval: Number(value) }),
        },
      );
      if (!response.ok) throw new Error();
      const data = await response.json();
      setStartInterval(data.appointment_start_interval);
      setMessage(t("Appointment start times saved."));
    } catch {
      setMessage(t("Could not save appointment start times."));
    } finally {
      setSavingStartInterval(false);
    }
  }

  async function loadStaffAppointmentPermission() {
    if (!shopSlug) return;

    try {
      const response = await fetch(
        `/api/shops/${encodeURIComponent(
          shopSlug
        )}/staff-appointment-permission`,
        {
          method: "GET",
          cache: "no-store",
        }
      );

      if (!response.ok) {
        const error = await response
          .json()
          .catch(() => ({}));

        setMessage(
          getErrorMessage(
            error,
            "Could not load staff appointment permissions."
          )
        );

        return;
      }

      const data = await response.json();

      setStaffAppointmentPermission(
        Boolean(
          data.staff_can_manage_other_staff_appointments
        )
      );

      setStaffAppointmentPermissionLoaded(true);
    } catch (error) {
      console.error(error);
      setMessage(
        "Could not load staff appointment permissions."
      );
    }
  }

  async function saveStaffAppointmentPermission(value) {
    if (!shopSlug || savingStaffAppointmentPermission) {
      return;
    }

    setSavingStaffAppointmentPermission(true);
    setMessage("");

    try {
      const response = await fetch(
        `/api/shops/${encodeURIComponent(
          shopSlug
        )}/staff-appointment-permission`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            staff_can_manage_other_staff_appointments:
              value,
          }),
        }
      );

      if (!response.ok) {
        const error = await response
          .json()
          .catch(() => ({}));

        setMessage(
          getErrorMessage(
            error,
            "Could not save staff appointment permissions."
          )
        );

        return;
      }

      const data = await response.json();

      setStaffAppointmentPermission(
        Boolean(
          data.staff_can_manage_other_staff_appointments
        )
      );

      setStaffAppointmentPermissionLoaded(true);
      setMessage("Staff appointment permission saved.");
    } catch (error) {
      console.error(error);
      setMessage(
        "Could not save staff appointment permissions."
      );
    } finally {
      setSavingStaffAppointmentPermission(false);
    }
  }

  async function loadData() {
    if (!shopSlug) return;

    const shopApi = `/api/shops/${encodeURIComponent(shopSlug)}`;

    try {
      const [
        barbersRes,
        servicesRes,
        catalogRes,
        blockedRes,
        availabilityRes,
        shopAvailabilityRes,
        shopBlockedRes,
      ] = await Promise.all([
        fetch(`${shopApi}/barbers`),
        fetch(`${shopApi}/services`),
        fetch(`${shopApi}/service-catalog`),
        fetch(`${shopApi}/blocked-times`),
        fetch(`${shopApi}/availability-rules`),
        fetch(`${shopApi}/shop-availability-rules`),
        fetch(`${shopApi}/shop-blocked-times`),
      ]);

      if (
        !barbersRes.ok ||
        !servicesRes.ok ||
        !catalogRes.ok ||
        !blockedRes.ok ||
        !availabilityRes.ok ||
        !shopAvailabilityRes.ok ||
        !shopBlockedRes.ok
      ) {
        setMessage("Could not load shop setup.");
        return;
      }

      const barbersData = await barbersRes.json();
      const servicesData = await servicesRes.json();
      const catalogData = await catalogRes.json();
      const blockedData = await blockedRes.json();
      const availabilityData =
        await availabilityRes.json();

      const shopAvailabilityData =
        await shopAvailabilityRes.json();

      const shopBlockedData =
        await shopBlockedRes.json();

      setBarbers(barbersData);
      setServices(servicesData);
      setServiceCatalog(catalogData);
      setBlockedTimes(blockedData);
      setAvailabilityRules(availabilityData);
      setShopAvailabilityRules(shopAvailabilityData);
      setShopBlockedTimes(shopBlockedData);

      if (barbersData.length > 0) {
        setSelectedBarberId((current) => {
          const stillExists = barbersData.some(
            (barber) => barber.id === current
          );

          if (current && stillExists) {
            return current;
          }

          return barbersData[0].id;
        });
      } else {
        setSelectedBarberId("");
      }
    } catch (error) {
      console.error(error);
      setMessage("Could not load shop setup.");
    }
  }

  useEffect(() => {
    if (!shopSlug) return;

    let cancelled = false;

    async function verifyOwnerAccess() {
      try {
        const response = await fetch("/api/auth/me", {
          method: "GET",
          cache: "no-store",
        });

        if (!response.ok) {
          router.replace(
            `/login?next=${encodeURIComponent(
              `/${shopSlug}/admin/setup`
            )}`
          );
          return;
        }

        const user = await response.json();
        const userShopSlug = String(user.shop_slug || "").trim();
        const role = String(user.role || "").trim().toLowerCase();

        if (userShopSlug !== String(shopSlug)) {
          router.replace(
            `/login?next=${encodeURIComponent(
              `/${shopSlug}/admin/setup`
            )}`
          );
          return;
        }

        if (role !== "owner") {
          router.replace(`/${shopSlug}/admin`);
          return;
        }

        if (!cancelled) {
          setOwnerAuthorized(true);
          setAccessChecked(true);
        }
      } catch (error) {
        console.error(error);
        router.replace(
          `/login?next=${encodeURIComponent(
            `/${shopSlug}/admin/setup`
          )}`
        );
      }
    }

    verifyOwnerAccess();

    return () => {
      cancelled = true;
    };
  }, [router, shopSlug]);

  useEffect(() => {
    if (shopSlug && ownerAuthorized) {
      loadData();
      loadStaffAppointmentPermission();
      loadStartInterval();
    }
  }, [shopSlug, ownerAuthorized]);

  function formatTime(value) {
    if (!value) return "";
    return String(value).slice(0, 5);
  }

  function formatDateTime(value) {
    if (!value) return "";

    return new Date(value).toLocaleString();
  }

  function formatDate(value) {
    if (!value) return "";

    const datePart = String(value).slice(0, 10);
    const [year, month, day] = datePart.split("-");

    if (!year || !month || !day) {
      return new Date(value).toLocaleDateString();
    }

    return new Date(
      Number(year),
      Number(month) - 1,
      Number(day)
    ).toLocaleDateString();
  }

  function isFullDay(block) {
    return (
      block.start_datetime?.endsWith("T00:00:00") &&
      block.end_datetime?.endsWith("T23:59:00")
    );
  }

  function getErrorMessage(error, fallback) {
    if (!error) return fallback;

    if (typeof error.detail === "string") {
      return error.detail;
    }

    if (
      error.detail &&
      typeof error.detail === "object" &&
      typeof error.detail.message === "string"
    ) {
      return error.detail.message;
    }

    return fallback;
  }

  function handleBarberChange(barberId) {
    setSelectedBarberId(barberId);

    setServiceName("");
    setServiceDuration("30");
    setServicePrice("");

    cancelEditingService();

    setAvailabilityDay("Monday");
    setAvailabilityStart("09:00");
    setAvailabilityEnd("17:00");

    setBlockReason(null);
    setBlockStart("");
    setBlockEnd("");

    setMessage("");
  }

  /*
   * SHOP-WIDE HOURS
   */

  async function addShopHours() {
    if (!shopHoursStart || !shopHoursEnd) {
      setMessage("Enter shop opening and closing times.");
      return;
    }

    if (shopHoursStart >= shopHoursEnd) {
      setMessage(
        "Shop closing time must be later than opening time."
      );
      return;
    }

    const response = await fetch(
      `/api/shops/${encodeURIComponent(
        shopSlug
      )}/shop-availability-rules`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          weekday: WEEKDAY_MAP[shopHoursDay],
          start_time: `${shopHoursStart}:00`,
          end_time: `${shopHoursEnd}:00`,
        }),
      }
    );

    if (!response.ok) {
      const error = await response
        .json()
        .catch(() => ({}));

      setMessage(
        getErrorMessage(
          error,
          "Could not save shop hours."
        )
      );

      return;
    }

    setMessage(`${shopHoursDay} shop hours saved.`);
    loadData();
  }

  async function deleteShopHours(ruleId) {
    const response = await fetch(
      `/api/shops/${encodeURIComponent(
        shopSlug
      )}/shop-availability-rules/${encodeURIComponent(
        ruleId
      )}`,
      {
        method: "DELETE",
      }
    );

    if (!response.ok) {
      const error = await response
        .json()
        .catch(() => ({}));

      setMessage(
        getErrorMessage(
          error,
          "Could not delete shop hours."
        )
      );

      return;
    }

    setMessage("Shop hours removed.");
    loadData();
  }

  async function closeShopWeekday(weekday) {
    const rulesForDay = shopAvailabilityRules.filter(
      (rule) => rule.weekday === weekday
    );

    if (rulesForDay.length === 0) {
      setMessage(
        `${WEEKDAY_NAMES[weekday]} is already closed.`
      );
      return;
    }

    const confirmed = window.confirm(
      `Mark the shop closed every ${WEEKDAY_NAMES[weekday]}?`
    );

    if (!confirmed) return;

    for (const rule of rulesForDay) {
      const response = await fetch(
        `/api/shops/${encodeURIComponent(
          shopSlug
        )}/shop-availability-rules/${encodeURIComponent(
          rule.id
        )}`,
        {
          method: "DELETE",
        }
      );

      if (!response.ok) {
        setMessage(
          `Could not mark ${WEEKDAY_NAMES[weekday]} closed.`
        );
        return;
      }
    }

    setMessage(
      `Shop is now closed on ${WEEKDAY_NAMES[weekday]}s.`
    );

    loadData();
  }

  /*
   * SHOP-WIDE ONE-TIME BLOCK
   */

  async function addShopBlockTime() {
    if (!shopBlockStart || !shopBlockEnd) {
      setMessage(
        "Enter the start and end of the shop-wide block."
      );
      return;
    }

    if (shopBlockStart >= shopBlockEnd) {
      setMessage(
        "Shop block end time must be later than start time."
      );
      return;
    }

    const response = await fetch(
      `/api/shops/${encodeURIComponent(
        shopSlug
      )}/shop-blocked-times`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          reason:
            shopBlockReason.trim() || "Closed",
          start_datetime: shopBlockStart,
          end_datetime: shopBlockEnd,
        }),
      }
    );

    if (!response.ok) {
      const error = await response
        .json()
        .catch(() => ({}));

      setMessage(
        getErrorMessage(
          error,
          "Could not block the shop."
        )
      );

      return;
    }

    setShopBlockReason(null);
    setShopBlockStart("");
    setShopBlockEnd("");

    setMessage("Shop-wide time blocked.");
    loadData();
  }

  /*
   * SHOP-WIDE FULL DAY
   */

  async function addShopFullDayClosure(
    reason = shopClosureReason
  ) {
    if (!shopClosureDate) {
      setMessage("Choose a closure date.");
      return;
    }

    const cleanReason =
      String(reason || "").trim() || "Closed";

    const response = await fetch(
      `/api/shops/${encodeURIComponent(
        shopSlug
      )}/shop-blocked-times`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          reason: cleanReason,
          start_datetime:
            `${shopClosureDate}T00:00:00`,
          end_datetime:
            `${shopClosureDate}T23:59:00`,
        }),
      }
    );

    if (!response.ok) {
      const error = await response
        .json()
        .catch(() => ({}));

      setMessage(
        getErrorMessage(
          error,
          "Could not close the shop."
        )
      );

      return;
    }

    setMessage(
      `${cleanReason} shop closure saved.`
    );

    loadData();
  }

  /*
   * SHOP-WIDE RECURRING BLOCK
   */

  function toggleRecurringWeekday(weekday) {
    setRecurringWeekdays((current) => {
      if (current.includes(weekday)) {
        return current.filter(
          (item) => item !== weekday
        );
      }

      return [...current, weekday].sort(
        (a, b) => a - b
      );
    });
  }

  async function addRecurringShopBlock() {
    if (!recurringReason.trim()) {
      setMessage(
        "Enter a reason for the recurring block."
      );
      return;
    }

    if (
      !recurringStartDate ||
      !recurringEndDate
    ) {
      setMessage(
        "Choose the recurring block start and end dates."
      );
      return;
    }

    if (recurringEndDate < recurringStartDate) {
      setMessage(

              "Recurring end date must be on or after start date."
      );
      return;
    }

    if (
      !recurringStartTime ||
      !recurringEndTime
    ) {
      setMessage(
        "Enter recurring start and end times."
      );
      return;
    }

    if (
      recurringStartTime >= recurringEndTime
    ) {
      setMessage(
        "Recurring end time must be later than start time."
      );
      return;
    }

    if (recurringWeekdays.length === 0) {
      setMessage(
        "Choose at least one weekday."
      );
      return;
    }

    const response = await fetch(
      `/api/shops/${encodeURIComponent(
        shopSlug
      )}/shop-blocked-times/recurring`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          reason: recurringReason.trim(),
          start_date: recurringStartDate,
          end_date: recurringEndDate,
          start_time: `${recurringStartTime}:00`,
          end_time: `${recurringEndTime}:00`,
          weekdays: recurringWeekdays,
        }),
      }
    );

    if (!response.ok) {
      const error = await response
        .json()
        .catch(() => ({}));

      setMessage(
        getErrorMessage(
          error,
          "Could not create recurring shop block."
        )
      );

      return;
    }

    const data = await response.json();

    setMessage(
      `Recurring shop block created${
        data.occurrences_created
          ? ` (${data.occurrences_created} occurrences).`
          : "."
      }`
    );

    loadData();
  }

  async function deleteShopBlockedTime(block) {
    const confirmed = window.confirm(
      `Delete this ${block.reason} shop block?`
    );

    if (!confirmed) return;

    const response = await fetch(
      `/api/shops/${encodeURIComponent(
        shopSlug
      )}/shop-blocked-times/${encodeURIComponent(
        block.id
      )}`,
      {
        method: "DELETE",
      }
    );

    if (!response.ok) {
      const error = await response
        .json()
        .catch(() => ({}));

      setMessage(
        getErrorMessage(
          error,
          "Could not delete shop block."
        )
      );

      return;
    }

    setMessage("Shop block deleted.");
    loadData();
  }

  async function deleteShopBlockedSeries(block) {
    if (!block.series_id) return;

    const confirmed = window.confirm(
      `Delete the entire recurring ${block.reason} series?`
    );

    if (!confirmed) return;

    const response = await fetch(
      `/api/shops/${encodeURIComponent(
        shopSlug
      )}/shop-blocked-time-series/${encodeURIComponent(
        block.series_id
      )}`,
      {
        method: "DELETE",
      }
    );

    if (!response.ok) {
      const error = await response
        .json()
        .catch(() => ({}));

      setMessage(
        getErrorMessage(
          error,
          "Could not delete recurring shop block."
        )
      );

      return;
    }

    setMessage(
      "Recurring shop block series deleted."
    );

    loadData();
  }

  /*
   * STAFF SERVICES
   */

  async function addService() {
    const duration = Number(serviceDuration);
    const price = Number(servicePrice);

    if (!selectedBarberId) {
      setMessage("Choose a staff member.");
      return;
    }

    if (!serviceName) {
      setMessage("Choose a service.");
      return;
    }

    if (!duration || duration <= 0) {
      setMessage("Enter a valid duration.");
      return;
    }

    if (
      servicePrice === "" ||
      Number.isNaN(price) ||
      price < 0
    ) {
      setMessage("Enter a valid price.");
      return;
    }

    const response = await fetch(
      `/api/shops/${encodeURIComponent(shopSlug)}/services`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          shop_slug: shopSlug,
          barber_id: selectedBarberId,
          name: serviceName,
          duration_minutes: duration,
          price,
        }),
      }
    );

    if (!response.ok) {
      const error = await response
        .json()
        .catch(() => ({}));

      setMessage(
        getErrorMessage(
          error,
          "Could not assign service."
        )
      );

      return;
    }

    setServiceName("");
    setServiceDuration("30");
    setServicePrice("");

    setMessage("Service assigned.");

    loadData();
  }

  function startEditingService(service) {
    setEditingServiceId(service.id);
    setEditedServiceName(service.name);

    setEditedServiceDuration(
      String(service.duration_minutes)
    );

    setEditedServicePrice(
      String(service.price)
    );

    setMessage("");
  }

  function cancelEditingService() {
    setEditingServiceId("");
    setEditedServiceName("");
    setEditedServiceDuration("");
    setEditedServicePrice("");
  }

  async function updateService(serviceId) {
    const duration = Number(
      editedServiceDuration
    );

    const price = Number(
      editedServicePrice
    );

    if (!editedServiceName) {
      setMessage("Choose a service.");
      return;
    }

    if (!duration || duration <= 0) {
      setMessage("Enter a valid duration.");
      return;
    }

    if (
      editedServicePrice === "" ||
      Number.isNaN(price) ||
      price < 0
    ) {
      setMessage("Enter a valid price.");
      return;
    }

    const response = await fetch(
      `/api/shops/${encodeURIComponent(
        shopSlug
      )}/services/${encodeURIComponent(
        serviceId
      )}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: editedServiceName,
          duration_minutes: duration,
          price,
        }),
      }
    );

    if (!response.ok) {
      const error = await response
        .json()
        .catch(() => ({}));

      setMessage(
        getErrorMessage(
          error,
          "Could not update service."
        )
      );

      return;
    }

    cancelEditingService();

    setMessage("Service updated.");

    loadData();
  }

  async function deleteService(service) {
    const confirmed = window.confirm(
      `Remove ${service.name} from this staff member?`
    );

    if (!confirmed) return;

    const response = await fetch(
      `/api/shops/${encodeURIComponent(
        shopSlug
      )}/services/${encodeURIComponent(
        service.id
      )}`,
      {
        method: "DELETE",
      }
    );

    if (!response.ok) {
      const error = await response
        .json()
        .catch(() => ({}));

      setMessage(
        getErrorMessage(
          error,
          "Could not remove service."
        )
      );

      return;
    }

    setMessage(
      "Service removed from staff member."
    );

    loadData();
  }

  /*
   * STAFF AVAILABILITY
   */

  async function addAvailabilityRule() {
    if (!selectedBarberId) {
      setMessage("Choose a staff member.");
      return;
    }

    if (
      !availabilityStart ||
      !availabilityEnd
    ) {
      setMessage(
        "Enter start and end times."
      );

      return;
    }

    if (
      availabilityStart >= availabilityEnd
    ) {
      setMessage(
        "End time must be later than start time."
      );

      return;
    }

    const response = await fetch(
      `/api/shops/${encodeURIComponent(
        shopSlug
      )}/availability-rules`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          barber_id: selectedBarberId,
          weekday:
            WEEKDAY_MAP[availabilityDay],
          start_time: `${availabilityStart}:00`,
          end_time: `${availabilityEnd}:00`,
        }),
      }
    );

    if (!response.ok) {
      const error = await response
        .json()
        .catch(() => ({}));

      setMessage(
        getErrorMessage(
          error,
          "Could not save availability."
        )
      );

      return;
    }

    setMessage(
      "Weekly availability saved."
    );

    loadData();
  }

  async function deleteAvailabilityRule(id) {
    const response = await fetch(
      `/api/shops/${encodeURIComponent(
        shopSlug
      )}/availability-rules/${encodeURIComponent(
        id
      )}`,
      {
        method: "DELETE",
      }
    );

    if (!response.ok) {
      setMessage(
        "Could not delete availability."
      );

      return;
    }

    setMessage(
      "Weekly availability deleted."
    );

    loadData();
  }

  /*
   * STAFF BLOCKS
   */

  async function blockTime() {
    if (!selectedBarberId) {
      setMessage("Choose a staff member.");
      return;
    }

    if (!blockStart || !blockEnd) {
      setMessage(
        "Enter the start and end of the blocked time."
      );

      return;
    }

    if (blockStart >= blockEnd) {
      setMessage(
        "End time must be later than start time."
      );

      return;
    }

    const response = await fetch(
      `/api/shops/${encodeURIComponent(
        shopSlug
      )}/blocked-times`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          barber_id: selectedBarberId,
          reason:
            blockReason.trim() || "Blocked",
          start_datetime: blockStart,
          end_datetime: blockEnd,
        }),
      }
    );

    if (!response.ok) {
      const error = await response
        .json()
        .catch(() => ({}));

      setMessage(
        getErrorMessage(
          error,
          "Could not block time."
        )
      );

      return;
    }

    setBlockReason(null);
    setBlockStart("");
    setBlockEnd("");

    setMessage("Time blocked.");

    loadData();
  }

  async function blockFullDay(reason) {
    if (!selectedBarberId || !fullDayDate) {
      setMessage(
        "Choose a staff member and date."
      );

      return;
    }

    const response = await fetch(
      `/api/shops/${encodeURIComponent(
        shopSlug
      )}/blocked-times`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          barber_id: selectedBarberId,
          reason,
          start_datetime:
            `${fullDayDate}T00:00:00`,
          end_datetime:
            `${fullDayDate}T23:59:00`,
        }),
      }
    );

    if (!response.ok) {
      const error = await response
        .json()
        .catch(() => ({}));

      setMessage(
        getErrorMessage(
          error,
          "Could not block full day."
        )
      );

      return;
    }

    setMessage(
      `${reason} full day blocked.`
    );

    loadData();
  }

  async function deleteBlockedTime(id) {
    const response = await fetch(
      `/api/shops/${encodeURIComponent(
        shopSlug
      )}/blocked-times/${encodeURIComponent(
        id
      )}`,
      {
        method: "DELETE",
      }
    );

    if (!response.ok) {
      const error = await response
        .json()
        .catch(() => ({}));

      setMessage(
        getErrorMessage(
          error,
          "Could not remove blocked time."
        )
      );

      return;
    }

    setMessage(
      "Blocked time removed."
    );

    loadData();
  }

  /*
   * DERIVED DATA
   */

  const selectedBarber = useMemo(() => {
    return (
      barbers.find(
        (barber) =>
          barber.id === selectedBarberId
      ) || null
    );
  }, [barbers, selectedBarberId]);

  const selectedBarberServices =
    useMemo(() => {
      return services
        .filter(
          (service) =>
            service.barber_id ===
            selectedBarberId
        )
        .sort((a, b) =>
          String(a.name).localeCompare(
            String(b.name)
          )
        );
    }, [
      services,
      selectedBarberId,
    ]);

  const availableCatalogServices =
    useMemo(() => {
      const assignedNames = new Set(
        selectedBarberServices.map(
          (service) =>
            String(service.name)
              .trim()
              .toLowerCase()
        )
      );

      return serviceCatalog
        .filter(
          (service) =>
            !assignedNames.has(
              String(service.name)
                .trim()
                .toLowerCase()
            )
        )
        .sort((a, b) =>
          String(a.name).localeCompare(
            String(b.name)
          )
        );
    }, [
      serviceCatalog,
      selectedBarberServices,
    ]);

  const selectedBarberAvailability =
    useMemo(() => {
      return availabilityRules
        .filter(
          (rule) =>
            rule.barber_id ===
            selectedBarberId
        )
        .sort((a, b) => {
          if (
            a.weekday !== b.weekday
          ) {
            return (
              a.weekday -
              b.weekday
            );
          }

          return String(
            a.start_time
          ).localeCompare(
            String(b.start_time)
          );
        });
    }, [
      availabilityRules,
      selectedBarberId,
    ]);

  const selectedBarberBlockedTimes =
    useMemo(() => {
      const now = new Date();

      return blockedTimes
        .filter(
          (block) =>
            block.barber_id ===
              selectedBarberId &&
            new Date(
              block.end_datetime
            ) >= now
        )
        .sort(
          (a, b) =>
            new Date(
              a.start_datetime
            ) -
            new Date(
              b.start_datetime
            )
        );
    }, [
      blockedTimes,
      selectedBarberId,
    ]);

  const sortedShopHours = useMemo(() => {
    return [...shopAvailabilityRules].sort(
      (a, b) => {
        if (a.weekday !== b.weekday) {
          return a.weekday - b.weekday;
        }

        return String(
          a.start_time
        ).localeCompare(
          String(b.start_time)
        );
      }
    );
  }, [shopAvailabilityRules]);

  const groupedShopHours = useMemo(() => {
    const grouped = {};

    for (  

          let weekday = 0;

      weekday <= 6;
      weekday++
    ) {
      grouped[weekday] = [];
    }

    for (const rule of sortedShopHours) {
      grouped[rule.weekday].push(rule);
    }

    return grouped;
  }, [sortedShopHours]);

  const upcomingShopBlockedTimes =
    useMemo(() => {
      const now = new Date();

      return [...shopBlockedTimes]
        .filter(
          (block) =>
            new Date(
              block.end_datetime
            ) >= now
        )
        .sort(
          (a, b) =>
            new Date(
              a.start_datetime
            ) -
            new Date(
              b.start_datetime
            )
        );
    }, [shopBlockedTimes]);

  if (!accessChecked || !ownerAuthorized) {
    return (
      <main className="min-h-screen bg-indigo-50 p-6">
        <div className="max-w-5xl mx-auto">
          <div className="bg-white p-6 rounded-2xl shadow-lg border border-indigo-200">
            <p className="font-bold text-gray-700">
              Checking access...
            </p>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-indigo-50 p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <section className="rounded-3xl shadow-lg p-6 border border-indigo-200 bg-gradient-to-r from-indigo-100 via-violet-50 to-white">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-sm font-extrabold uppercase tracking-widest text-indigo-700 mb-2">
                {shopSlug}
              </p>

              <h1 className="text-5xl font-extrabold tracking-tight text-gray-950">
                <ShopMessage>Shop Setup</ShopMessage>
              </h1>

              <p className="mt-2 text-lg text-gray-700">
                {t("Manage shop hours, closures, staff schedules, and services.")}
              </p>
            </div>

            <a
              href={`/${shopSlug}/admin`}
              className="inline-flex items-center justify-center bg-blue-600 text-white px-5 py-3 rounded-xl font-bold shadow hover:bg-blue-700"
            >
              <ShopMessage>Admin Home</ShopMessage>
            </a>
          </div>
        </section>

        {message && (
          <div className="bg-green-100 p-3 rounded-xl font-bold">
            {message}
          </div>
        )}

        {/* STAFF APPOINTMENT PERMISSIONS */}

        <div className="bg-white p-6 rounded-2xl shadow-lg border border-indigo-200 space-y-4">
          <div>
            <h2 className="text-2xl font-bold">
              {t("Staff Appointment Access")}
            </h2>

            <p className="text-gray-600 mt-1">
              {t("Decide whether staff can manage appointments assigned to other staff members.")}
            </p>
          </div>

          {!staffAppointmentPermissionLoaded ? (
            <p className="text-gray-500">
              {t("Loading staff appointment setting...")}
            </p>
          ) : (
            <div className="space-y-3">
              <p className="font-bold">
                {t("Can staff manage other staff members' appointments?")}
              </p>

              <label
                className={`block border-2 rounded-2xl p-4 cursor-pointer ${
                  !staffAppointmentPermission
                    ? "border-indigo-500 bg-indigo-50"
                    : "border-gray-200 bg-white"
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="staffAppointmentPermission"
                    checked={!staffAppointmentPermission}
                    disabled={savingStaffAppointmentPermission}
                    onChange={() =>
                      saveStaffAppointmentPermission(false)
                    }
                    className="mt-1"
                  />

                  <div>
                    <p className="font-extrabold">
                      {t("No")}
                    </p>

                    <p className="text-sm text-gray-600 mt-1">
                      {t("Staff can view everyone's schedule but can only add, change, or cancel their own appointments.")}
                    </p>
                  </div>
                </div>
              </label>

              <label
                className={`block border-2 rounded-2xl p-4 cursor-pointer ${
                  staffAppointmentPermission
                    ? "border-indigo-500 bg-indigo-50"
                    : "border-gray-200 bg-white"
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="staffAppointmentPermission"
                    checked={staffAppointmentPermission}
                    disabled={savingStaffAppointmentPermission}
                    onChange={() =>
                      saveStaffAppointmentPermission(true)
                    }
                    className="mt-1"
                  />

                  <div>
                    <p className="font-extrabold">
                      {t("Yes")}
                    </p>

                    <p className="text-sm text-gray-600 mt-1">
                      {t("Staff can add, change, or cancel appointments for any staff member.")}
                    </p>
                  </div>
                </div>
              </label>

              {savingStaffAppointmentPermission && (
                <p className="text-sm font-semibold text-indigo-700">
                  {t("Saving...")}
                </p>
              )}
            </div>
          )}
        </div>

        {/* SHOP-WIDE SETTINGS */}

        <div className="bg-white p-6 rounded-2xl shadow-lg border border-indigo-200 space-y-3">
          <label htmlFor="appointment-start-interval" className="block text-2xl font-bold">
            {t("Appointment start times")}
          </label>
          <p id="appointment-start-interval-help" className="text-gray-600">
            {t("Applies to online booking and the AI Receptionist.")}
          </p>
          <select
            id="appointment-start-interval"
            aria-describedby="appointment-start-interval-help"
            className="rounded-lg border border-gray-300 bg-white p-2"
            value={startInterval ?? ""}
            disabled={startInterval === null || savingStartInterval}
            onChange={(event) => saveStartInterval(event.target.value)}
          >
            {startInterval === null && <option value="">—</option>}
            <option value="15">{t("Every 15 minutes")}</option>
            <option value="30">{t("On the hour and half hour")}</option>
            <option value="60">{t("On the hour only")}</option>
          </select>
        </div>

        <div className="bg-white p-6 rounded-2xl shadow-lg border border-indigo-200 space-y-5">
          <div>
            <h2 className="text-2xl font-bold">
              {t("Shop Hours")}
            </h2>

            <p className="text-gray-600 mt-1">
              {t("These hours apply to the entire shop. A day with no hours is closed.")}
            </p>
          </div>

          <select
            value={shopHoursDay}
            onChange={(event) =>
              setShopHoursDay(
                event.target.value
              )
            }
            className="border p-3 rounded w-full"
          >
            {WEEKDAYS.map((day) => (
              <option
                key={day}
                value={day}
              >
                {t(day)}
              </option>
            ))}
          </select>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="font-bold mb-1">
                {t("Opens")}
              </p>

              <input
                type="time"
                value={shopHoursStart}
                onChange={(event) =>
                  setShopHoursStart(
                    event.target.value
                  )
                }
                className="border p-3 rounded w-full"
              />
            </div>

            <div>
              <p className="font-bold mb-1">
                {t("Closes")}
              </p>

              <input
                type="time"
                value={shopHoursEnd}
                onChange={(event) =>
                  setShopHoursEnd(
                    event.target.value
                  )
                }
                className="border p-3 rounded w-full"
              />
            </div>
          </div>

          <button
            onClick={addShopHours}
            className="bg-black text-white px-4 py-3 rounded-xl font-bold"
          >
            {t("Save Shop Hours")}
          </button>

          <div className="space-y-2">
            {WEEKDAYS.map((dayName) => {
              const weekday =
                WEEKDAY_MAP[dayName];

              const rules =
                groupedShopHours[
                  weekday
                ] || [];

              return (
                <div
                  key={dayName}
                  className="border rounded-xl p-3"
                >
                  <div className="flex justify-between items-center gap-3">
                    <div>
                      <p className="font-bold">
                        {t(dayName)}
                      </p>

                      {rules.length === 0 ? (
                        <p className="text-sm text-gray-500">
                          {t("Closed")}
                        </p>
                      ) : (
                        rules.map((rule) => (
                          <div
                            key={rule.id}
                            className="text-sm text-gray-700 mt-1"
                          >
                            {formatTime(
                              rule.start_time
                            )}{" "}
                            -{" "}
                            {formatTime(
                              rule.end_time
                            )}
                          </div>
                        ))
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2 justify-end">
                      {rules.map((rule) => (
                        <button
                          key={rule.id}

                          onClick={() =>
                            deleteShopHours(
                              rule.id
                            )
                          }
                          className="bg-red-500 text-white px-3 py-1 rounded"
                        >
                          {t("Delete")} {formatTime(rule.start_time)}–
                          {formatTime(rule.end_time)}
                        </button>
                      ))}

                      {rules.length > 0 && (
                        <button
                          onClick={() =>
                            closeShopWeekday(
                              weekday
                            )
                          }
                          className="bg-gray-200 px-3 py-1 rounded"
                        >
                          {t("Closed")}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl shadow-lg border border-indigo-200 space-y-5">
          <div>
            <h2 className="text-2xl font-bold">
              {t("Shop Closures & Breaks")}
            </h2>

            <p className="text-gray-600 mt-1"><ShopMessage>{"These blocks apply to every staff member in the shop."}</ShopMessage></p>
          </div>

          <div className="border rounded-2xl p-4 space-y-3">
            <h3 className="text-xl font-bold">
              {t("One-Time Time Block")}
            </h3>

            <p className="text-sm text-gray-600"><ShopMessage>{"Use this for a staff meeting, special closure, or another one-time period when nobody can be booked."}</ShopMessage></p>

            <input
              type="text"
              value={shopBlockReason}
              onChange={(event) =>
                setShopBlockReason(
                  event.target.value
                )
              }
              placeholder={t("Reason")}
              className="border p-3 rounded w-full"
            />

            <input
              type="datetime-local"

              value={shopBlockStart}
              onChange={(event) =>
                setShopBlockStart(
                  event.target.value
                )
              }
              className="border p-3 rounded w-full"
            />

            <input
              type="datetime-local"
              value={shopBlockEnd}
              onChange={(event) =>
                setShopBlockEnd(
                  event.target.value
                )
              }
              className="border p-3 rounded w-full"
            />

            <button
              onClick={addShopBlockTime}
              className="bg-black text-white px-4 py-3 rounded-xl font-bold"
            >
              {t("Block Entire Shop")}
            </button>
          </div>

          <div className="border rounded-2xl p-4 space-y-3">
            <h3 className="text-xl font-bold">
              {t("Full-Day Shop Closure")}
            </h3>

            <p className="text-sm text-gray-600"><ShopMessage>{"Use this for a holiday, vacation day, weather closure, or other full-day closing."}</ShopMessage></p>

            <input
              type="date"
              value={shopClosureDate}
              onChange={(event) =>
                setShopClosureDate(
                  event.target.value
                )
              }
              className="border p-3 rounded w-full"
            />

            <input
              type="text"
              value={shopClosureReason}
              onChange={(event) =>
                setShopClosureReason(
                  event.target.value
                )
              }
              placeholder={t("Reason")}
              className="border p-3 rounded w-full"
            />

            <div className="flex flex-wrap gap-3">
              <button
                onClick={() =>
                  addShopFullDayClosure(
                    shopClosureReason
                  )
                }
                className="bg-black text-white px-4 py-3 rounded-xl font-bold"
              >
                {t("Close Shop")}
              </button>

              <button
                onClick={() =>
                  addShopFullDayClosure(
                    "Vacation"
                  )
                }
                className="bg-gray-800 text-white px-4 py-3 rounded-xl font-bold"
              >
                {t("Vacation")}
              </button>

              <button
                onClick={() =>
                  addShopFullDayClosure(
                    "Holiday"
                  )
                }
                className="bg-gray-200 px-4 py-3 rounded-xl font-bold"
              >
                {t("Holiday")}
              </button>
            </div>
          </div>

          <div className="border rounded-2xl p-4 space-y-3">
            <h3 className="text-xl font-bold">
              {t("Recurring Shop Block")}
            </h3>

            <p className="text-sm text-gray-600"><ShopMessage>{"Use this for a recurring lunch, staff meeting, or another shop-wide break."}</ShopMessage></p>

            <input
              type="text"
              value={recurringReason}
              onChange={(event) =>
                setRecurringReason(
                  event.target.value
                )
              }
              placeholder={t("Reason")}
              className="border p-3 rounded w-full"
            />

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="font-bold mb-1">
                  {t("Start Date")}
                </p>

                <input
                  type="date"
                  value={recurringStartDate}
                  onChange={(event) =>
                    setRecurringStartDate(
                      event.target.value
                    )
                  }
                  className="border p-3 rounded w-full"
                />
              </div>

              <div>
                <p className="font-bold mb-1">
                  {t("End Date")}
                </p>

                <input
                  type="date"
                  value={recurringEndDate}
                  onChange={(event) =>
                    setRecurringEndDate(
                      event.target.value
                    )
                  }
                  className="border p-3 rounded w-full"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="font-bold mb-1">
                  {t("Start Time")}
                </p>

                <input
                  type="time"
                  value={recurringStartTime}
                  onChange={(event) =>
                    setRecurringStartTime(
                      event.target.value
                    )
                  }
                  className="border p-3 rounded w-full"
                />
              </div>

              <div>
                <p className="font-bold mb-1">
                  {t("End Time")}
                </p>

                <input
                  type="time"
                  value={recurringEndTime}
                  onChange={(event) =>
                    setRecurringEndTime(
                      event.target.value
                    )
                  }
                  className="border p-3 rounded w-full"
                />
              </div>
            </div>

            <div>
              <p className="font-bold mb-2">
                {t("Days")}
              </p>

              <div className="grid gap-2 sm:grid-cols-4">
                {WEEKDAYS.map(
                  (dayName) => {
                    const weekday =
                      WEEKDAY_MAP[
                        dayName
                      ];

                    const checked =
                      recurringWeekdays.includes(
                        weekday
                      );

                    return (
                      <label
                        key={dayName}
                        className="border rounded-xl p-3 flex items-center gap-2 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={
                            checked
                          }
                          onChange={() =>
                            toggleRecurringWeekday(
                              weekday
                            )
                          }
                        />

                        <span>
                          {t(dayName)}
                        </span>
                      </label>
                    );
                  }
                )}
              </div>
            </div>

            <button
              onClick={addRecurringShopBlock}
              className="bg-black text-white px-4 py-3 rounded-xl font-bold"
            >
              {t("Save Recurring Block")}
            </button>
          </div>

          <div className="space-y-2">
            <h3 className="text-xl font-bold">
              {t("Upcoming Shop-Wide Blocks")}
            </h3>

            {upcomingShopBlockedTimes.length ===
            0 ? (
              <p className="text-gray-500">
                {t("No upcoming shop-wide closures")}
                or breaks.
              </p>
            ) : (
              upcomingShopBlockedTimes.map(
                (block) => (
                  <div
                    key={block.id}
                    className="border rounded-xl p-3 flex justify-between items-center gap-4"
                  >
                    <div>
                      <p className="font-bold">
                        {block.reason}
                      </p>

                      <p className="text-sm text-gray-600">
                        {isFullDay(block)
                          ? formatDate(
                              block.start_datetime
                            )
                          : `${formatDateTime(
                              block.start_datetime
                            )} - ${formatDateTime(
                              block.end_datetime
                            )}`}
                      </p>

                      {block.series_id && (
                        <p className="text-xs text-gray-500 mt-1">
                          {t("Recurring")}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2 justify-end">
                      <button
                        onClick={() =>
                          deleteShopBlockedTime(
                            block
                          )
                        }
                        className="bg-red-500 text-white px-3 py-2 rounded"
                      >
                        {t("Delete This One")}
                      </button>

                      {block.series_id && (
                        <button
                          onClick={() =>
                            deleteShopBlockedSeries(
                              block
                            )
                          }
                          className="bg-red-700 text-white px-3 py-2 rounded"
                        >
                          {t("Delete Series")}
                        </button>
                      )}
                    </div>
                  </div>
                )
              )
            )}
          </div>
        </div>


        {/* INDIVIDUAL STAFF SETTINGS */}

        <div className="bg-white p-6 rounded-2xl shadow-lg border border-indigo-200 space-y-4">
          <h2 className="text-2xl font-bold">
            {t("Staff Member")}
          </h2>

          <p className="text-gray-600">
            Choose the staff member whose
            services, availability, and blocked
            time you want to manage.
          </p>

          <a
            href={`/${shopSlug}/admin/staff`}
            className="inline-block font-semibold text-indigo-700 underline"
          >
            <ShopMessage>Staff &amp; Services</ShopMessage>
          </a>

          {barbers.length === 0 ? (
            <div className="space-y-3">
              <p className="text-gray-500">
                {t("No staff members found.")}
              </p>

            </div>
          ) : (
            <select
              value={selectedBarberId}
              onChange={(event) =>
                handleBarberChange(
                  event.target.value
                )
              }
              className="border p-3 rounded w-full"
            >
              {barbers.map((barber) => (
                <option
                  key={barber.id}
                  value={barber.id}
                >
                  {barber.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {selectedBarber && (
          <>
            <div className="bg-white p-6 rounded-2xl shadow-lg border border-indigo-200 space-y-4">
              <h2 className="text-2xl font-bold"><ShopMessage>{"Services"}</ShopMessage></h2>

              <p className="text-gray-600">
                Assign services to{" "}
                <strong>
                  {selectedBarber.name}

                </strong>{" "}
                from the shop&apos;s master service
                list.
              </p>

              <select
                value={serviceName}
                onChange={(event) =>
                  setServiceName(
                    event.target.value
                  )
                }
                className="border p-3 rounded w-full"
              >
                <option value="">
                  {t("Choose service")}
                </option>

                {availableCatalogServices.map(
                  (service) => (
                    <option
                      key={service.id}
                      value={service.name}
                    >
                      {service.name}
                    </option>
                  )
                )}
              </select>

              {availableCatalogServices.length ===
                0 && (
                <p className="text-sm text-gray-500">
                  All shop services are already
                  assigned to{" "}
                  {selectedBarber.name}.
                </p>
              )}

              <input
                type="number"
                min="1"
                placeholder={t("Duration in minutes")}
                value={serviceDuration}
                onChange={(event) =>
                  setServiceDuration(
                    event.target.value
                  )
                }
                className="border p-3 rounded w-full"
              />

              <input
                type="number"
                min="0"
                step="0.01"
                placeholder={t("Price")}
                value={servicePrice}
                onChange={(event) =>
                  setServicePrice(
                    event.target.value
                  )
                }
                className="border p-3 rounded w-full"
              />

              <button
                onClick={addService}
                disabled={
                  !serviceName ||
                  !selectedBarberId
                }
                className={`px-4 py-3 rounded-xl font-bold ${
                  !serviceName ||
                  !selectedBarberId
                    ? "bg-gray-300 text-gray-600 cursor-not-allowed"
                    : "bg-black text-white"
                }`}
              >
                {t("Assign Service")}
              </button>

              <div className="space-y-2">
                {selectedBarberServices.length ===
                0 ? (
                  <p className="text-gray-500">
                    No services assigned to{" "}
                    {selectedBarber.name}.
                  </p>
                ) : (
                  selectedBarberServices.map(
                    (service) => (
                      <div
                        key={service.id}
                        className="border rounded-xl p-4"
                      >
                        {editingServiceId ===
                        service.id ? (
                          <div className="space-y-3">
                            <select
                              value={
                                editedServiceName
                              }
                              onChange={(
                                event
                              ) =>
                                setEditedServiceName(
                                  event.target
                                    .value
                                )
                              }
                              className="border p-3 rounded w-full"
                            >
                              {serviceCatalog.map(
                                (
                                  catalogService
                                ) => (
                                  <option
                                    key={
                                      catalogService.id
                                    }
                                    value={
                                      catalogService.name
                                    }
                                  >
                                    {
                                      catalogService.name
                                    }
                                  </option>
                                )
                              )}
                            </select>

                            <input
                              type="number"
                              min="1"
                              value={
                                editedServiceDuration
                              }
                              onChange={(
                                event
                              ) =>
                                setEditedServiceDuration(
                                  event.target
                                    .value
                                )
                              }
                              className="border p-3 rounded w-full"
                              placeholder={t("Duration in minutes")}
                            />

                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={
                                editedServicePrice
                              }
                              onChange={(
                                event
                              ) =>
                                setEditedServicePrice(
                                  event.target
                                    .value
                                )
                              }
                              className="border p-3 rounded w-full"
                              placeholder={t("Price")}
                            />

                            <div className="flex gap-2">
                              <button
                                onClick={() =>
                                  updateService(
                                    service.id
                                  )
                                }
                                className="bg-black text-white px-4 py-2 rounded-xl"
                              >
                                {t("Save")}
                              </button>

                              <button
                                onClick={
                                  cancelEditingService
                                }
                                className="bg-gray-200 px-4 py-2 rounded-xl"
                              >
                                {t("Cancel")}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex justify-between items-center gap-4">
                            <div>
                              <p className="font-bold">
                                {
                                  service.name
                                }
                              </p>

                              <p className="text-sm text-gray-600">
                                {
                                  service.duration_minutes
                                }{" "}
                                minutes · $
                                {Number(
                                  service.price
                                ).toFixed(2)}
                              </p>
                            </div>

                            <div className="flex gap-2">
                              <button
                                onClick={() =>
                                  startEditingService(
                                    service
                                  )
                                }
                                className="bg-black text-white px-3 py-2 rounded"
                              >
                                <ShopMessage>Edit</ShopMessage>
                              </button>

                              <button
                                onClick={() =>
                                  deleteService(
                                    service
                                  )
                                }
                                className="bg-red-500 text-white px-3 py-2 rounded"
                              >
                                {t("Remove")}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  )
                )}
              </div>
            </div>

            <div className="bg-white p-6 rounded-2xl shadow-lg border border-indigo-200 space-y-4">
              <h2 className="text-2xl font-bold">
                {t("Weekly Availability")}
              </h2>

              <p className="text-gray-600">
                Set the normal weekly schedule
                for{" "}
                <strong>
                  {selectedBarber.name}
                </strong>
                .
              </p>

              <select
                value={availabilityDay}
                onChange={(event) =>
                  setAvailabilityDay(
                    event.target.value
                  )
                }
                className="border p-3 rounded w-full"
              >
                {Object.keys(
                  WEEKDAY_MAP
                ).map((day) => (
                  <option
                    key={day}
                    value={day}
                  >
                    {t(day)}
                  </option>
                ))}
              </select>

              <input
                type="time"
                value={availabilityStart}
                onChange={(event) =>
                  setAvailabilityStart(
                    event.target.value
                  )
                }
                className="border p-3 rounded w-full"
              />

              <input
                type="time"
                value={availabilityEnd}
                onChange={(event) =>
                  setAvailabilityEnd(
                    event.target.value
                  )
                }
                className="border p-3 rounded w-full"
              />

              <button
                onClick={addAvailabilityRule}
                className="bg-black text-white px-4 py-3 rounded-xl"
              >
                {t("Save Availability")}
              </button>

              <div className="space-y-2">
                {selectedBarberAvailability.length ===
                0 ? (
                  <p className="text-gray-500">
                    No weekly availability for{" "}
                    {selectedBarber.name}.
                  </p>
                ) : (
                  selectedBarberAvailability.map(
                    (rule) => (
                      <div
                        key={rule.id}
                        className="border rounded-xl p-3 flex justify-between items-center"
                      >
                        <div>
                          {
                            WEEKDAY_NAMES[
                              rule.weekday
                            ]
                          }{" "}
                          ·{" "}
                          {formatTime(
                            rule.start_time
                          )}{" "}
                          -{" "}
                          {formatTime(
                            rule.end_time
                          )}
                        </div>

                        <button
                          onClick={() =>
                            deleteAvailabilityRule(
                              rule.id
                            )
                          }
                          className="bg-red-500 text-white px-3 py-1 rounded"
                        ><ShopMessage>{"Delete"}</ShopMessage></button>
                      </div>
                    )
                  )
                )}
              </div>
            </div>

            <div className="bg-white p-6 rounded-2xl shadow-lg border border-indigo-200 space-y-4">
              <h2 className="text-2xl font-bold">
                {t("Quick Block Time")}
              </h2>

              <p className="text-gray-600">
                Block a specific period for{" "}
                <strong>
                  {selectedBarber.name}
                </strong>
                .
              </p>

              <input
                value={blockReason}
                onChange={(event) =>
                  setBlockReason(
                    event.target.value
                  )
                }
                placeholder={t("Reason")}
                className="border p-3 rounded w-full"
              />

              <input
                type="datetime-local"
                value={blockStart}
                onChange={(event) =>
                  setBlockStart(
                    event.target.value
                  )
                }
                className="border p-3 rounded w-full"
              />

              <input
                type="datetime-local"
                value={blockEnd}
                onChange={(event) =>
                  setBlockEnd(
                    event.target.value
                  )
                }
                className="border p-3 rounded w-full"
              />

              <button
                onClick={blockTime}
                className="bg-black text-white px-4 py-3 rounded-xl"
              >
                {t("Block Time")}
              </button>

              <div className="space-y-2 pt-2">
                <h3 className="text-lg font-bold">
                  {t("Upcoming Blocked Times")}
                </h3>

                {selectedBarberBlockedTimes.length ===
                0 ? (
                  <p className="text-gray-500">
                    {t("No upcoming blocked times")}
                    for{" "}
                    {selectedBarber.name}.
                  </p>
                ) : (
                  selectedBarberBlockedTimes.map(
                    (block) => (
                      <div
                        key={block.id}
                        className="border rounded-xl p-3 flex justify-between items-center gap-4"
                      >
                        <div>
                          {block.reason} ·{" "}
                          {isFullDay(block)
                            ? formatDate(
                                block.start_datetime
                              )
                            : formatDateTime(
                                block.start_datetime
                              )}
                        </div>

                        <button
                          onClick={() =>
                            deleteBlockedTime(
                              block.id
                            )
                          }
                          className="bg-red-500 text-white px-3 py-1 rounded"
                        ><ShopMessage>{"Delete"}</ShopMessage></button>
                      </div>
                    )
                  )
                )}
              </div>
            </div>

            <div className="bg-white p-6 rounded-2xl shadow-lg border border-indigo-200 space-y-4">
              <h2 className="text-2xl font-bold">
                {t("Full Day Block")}
              </h2>

              <p className="text-gray-600">
                Mark a vacation or closed day
                for{" "}
                <strong>
                  {selectedBarber.name}
                </strong>
                .
              </p>

              <input
                type="date"
                value={fullDayDate}
                onChange={(event) =>
                  setFullDayDate(
                    event.target.value
                  )
                }
                className="border p-3 rounded w-full"
              />

              <div className="flex gap-3">
                <button
                  onClick={() =>
                    blockFullDay(
                      "Vacation"
                    )
                  }
                  className="bg-black text-white px-4 py-3 rounded-xl"
                >
                  {t("Vacation")}
                </button>

                <button
                  onClick={() =>
                    blockFullDay(
                      "Closed"
                    )
                  }
                  className="bg-red-600 text-white px-4 py-3 rounded-xl"
                >
                  {t("Closed")}
                </button>
              </div>
            </div>
          </>
        )}

        <a
          href={`/${shopSlug}/admin`}
          className="inline-flex items-center justify-center bg-blue-600 text-white px-5 py-3 rounded-xl font-bold shadow hover:bg-blue-700"
        >
          <ShopMessage>Admin Home</ShopMessage>
        </a>
      </div>
    </main>
  );
} 
