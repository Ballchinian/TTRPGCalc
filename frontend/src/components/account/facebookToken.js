const FACEBOOK_APP_ID = import.meta.env.VITE_FACEBOOK_APP_ID;

const loadSdk = () => new Promise((resolve, reject) => {
    if (window.FB) { resolve(window.FB); return; }
    if (!FACEBOOK_APP_ID) { reject(new Error("Facebook sign-in is not configured yet.")); return; }
    window.fbAsyncInit = () => {
        window.FB.init({ appId: FACEBOOK_APP_ID, cookie: true, xfbml: false, version: "v21.0" });
        resolve(window.FB);
    };
    const script = Object.assign(document.createElement("script"), {
        src: "https://connect.facebook.net/en_US/sdk.js",
        async: true,
        onerror: () => reject(new Error("Failed to load the Facebook SDK.")),
    });
    document.body.appendChild(script);
});

export async function facebookToken() {
    const FB = await loadSdk();
    return new Promise((resolve, reject) => {
        FB.login(response => {
            const token = response?.authResponse?.accessToken;
            if (token) resolve(token);
            else reject(new Error("Facebook sign-in was cancelled."));
        }, { scope: "public_profile,email" });
    });
}
