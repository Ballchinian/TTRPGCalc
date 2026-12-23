import * as Yup from "yup";

export const newPasswordRules = {
    password: Yup.string().min(8, "Minimum 8 characters").max(128, "Maximum 128 characters").required("Password is required"),
    confirmPassword: Yup.string()
        .oneOf([Yup.ref("password"), null], "Passwords must match")
        .required("Please confirm your password"),
};
