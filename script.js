
import { initializeApp } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, onAuthStateChanged, signOut, updateProfile, GoogleAuthProvider, signInWithPopup } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-auth.js";
import { getDatabase, ref, set, push, get, child, onValue, remove, update, query, orderByChild, equalTo, increment, runTransaction } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-database.js";

const firebaseConfig = {
apiKey: "AIzaSyCM0uOmXMVHAxuDjA86SQjTVgBs-yDjb8g",
authDomain: "frampakistan.firebaseapp.com",
databaseURL: "https://frampakistan-default-rtdb.firebaseio.com",
projectId: "frampakistan",
storageBucket: "frampakistan.appspot.com",
messagingSenderId: "101915821158",
appId: "1:101915821158:web:35b8f9d896707c2c6259a7",
measurementId: "G-D9GQCDGBT4"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);

window.firebase = { auth, db, ref, set, push, get, child, onValue, remove, update, query, orderByChild, equalTo, createUserWithEmailAndPassword, signInWithEmailAndPassword, onAuthStateChanged, signOut, updateProfile, increment, GoogleAuthProvider, signInWithPopup, runTransaction };

document.addEventListener('DOMContentLoaded', () => {
    if (!window.firebase) {
        console.error("Firebase is not initialized!");
        return;
    }

    const { auth, db, ref, set, push, get, child, onValue, remove, update, query, orderByChild, equalTo, createUserWithEmailAndPassword, signInWithEmailAndPassword, onAuthStateChanged, signOut, updateProfile, increment, GoogleAuthProvider, signInWithPopup, runTransaction } = window.firebase;

    // --- PWA INSTALLATION LOGIC ---
    let deferredPrompt;
    const installPwaBanner = document.getElementById('pwa-install-banner');
    const installAppBtn = document.getElementById('install-app-btn');
    const closeInstallBannerBtn = document.getElementById('close-install-banner-btn');

    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredPrompt = e;
        if (installPwaBanner && !window.matchMedia('(display-mode: standalone)').matches) {
            installPwaBanner.classList.remove('hidden');
        }
    });

    if (installAppBtn) {
        installAppBtn.addEventListener('click', async () => {
            if (installPwaBanner) installPwaBanner.classList.add('hidden');
            if (deferredPrompt) {
                deferredPrompt.prompt();
                const { outcome } = await deferredPrompt.userChoice;
                console.log(`User response to the install prompt: ${outcome}`);
                deferredPrompt = null;
            }
        });
    }
    if(closeInstallBannerBtn) {
        closeInstallBannerBtn.addEventListener('click', () => {
            if (installPwaBanner) installPwaBanner.classList.add('hidden');
        });
    }

    window.addEventListener('appinstalled', () => {
        if (installPwaBanner) installPwaBanner.classList.add('hidden');
        deferredPrompt = null;
        console.log('PWA was installed');
    });
    
    // --- NOTIFICATION API ---
    if ("Notification" in window) {
        if (Notification.permission !== "granted" && Notification.permission !== "denied") {
            Notification.requestPermission();
        }
    }
    function sendLocalNotification(title, body, url = null) {
        if (Notification.permission === "granted") {
            const options = {
                body: body,
                icon: 'icons/icon-192x192.png',
                badge: 'icons/icon-96x96.png'
            };
            const notif = new Notification(title, options);
            if(url) {
                notif.onclick = function(event) {
                    event.preventDefault();
                    window.open(url, '_blank');
                }
            }
        }
    }


    // --- STATE MANAGEMENT & CONSTANTS ---
    const IMGBB_API_KEY = 'db801e55f83a34710dc37d103f1048a8';
    const allScreens = document.querySelectorAll('.app-screen');
    const historyStack = []; 
    let allAdsData = [];
    let allCategoriesData = [];
    let currentFilters = { category: 'All', location: 'All Pakistan', brand: 'All Brands', minPrice: null, maxPrice: null, searchTerm: '' };
    let currentEditingAd = null; 
    let currentViewingAd = null; 
    let currentBoostingAdId = null;
    let currentChatKey = null; 
    let chatListener = null; 
    let uploadedImageUrls = []; 
    let uploadedAvatarUrl = null; // For store creation
    let currentLocationTargetId = null; 
    let screenshotFile = null;
    let orderScreenshotFile = null;
    let currentPurchaseDetails = { planId: null, planName: null, price: 0 };
    let toastTimeout;
    const boostIntervals = {};
    let eventBannerData = null;
    let currentPaymentMethod = 'easypaisa';
    let orderListener = null;
    let currentReviewOrder = null;

    // --- AUTHENTICATION STATE ---
    let currentUser = null; 
    let currentUserProfile = null;
    let nextScreenAfterLogin = null; 
    
    // --- CUSTOM TOAST NOTIFICATION ---
    window.showToast = (message, type = 'success', duration = 3000) => {
        const toast = document.getElementById('toast-notification');
        if (!toast) return;
        clearTimeout(toastTimeout);
        toast.textContent = message;
        toast.className = 'show';
        toast.classList.add(type);
        toastTimeout = setTimeout(() => {
            toast.classList.remove('show');
        }, duration);
    };

    // --- FIREBASE AUTH LISTENER ---
    onAuthStateChanged(auth, (user) => {
        if (user) {
            currentUser = user;
            const userRef = ref(db, 'users/' + user.uid);
            onValue(userRef, (snapshot) => {
                if (snapshot.exists()) {
                    currentUserProfile = snapshot.val();
                    if (currentUserProfile.status === 'suspended') {
                        showToast('Your account has been suspended.', 'error');
                        signOut(auth);
                        return;
                    }
                }
                
                if (historyStack[historyStack.length - 1] === 'account-screen') updateAccountScreenView();
                if (historyStack[historyStack.length - 1] === 'settings-screen') renderSettingsScreen();
                if (historyStack[historyStack.length - 1] === 'sell-screen') populateSellFormUserInfo();
                if (historyStack[historyStack.length - 1] === 'my-orders-screen') renderMyOrders();
                fetchAllAds(); 
                checkForNewMail();
                checkOrderNotifications();
                if (nextScreenAfterLogin) {
                    navigateTo(nextScreenAfterLogin.screenId, false, nextScreenAfterLogin.params);
                    nextScreenAfterLogin = null; 
                } else if (historyStack.includes('auth-screen')) {
                    if(currentUserProfile && !currentUserProfile.storeName && !currentUserProfile.storeSetupSkipped) {
                        navigateTo('create-store-screen');
                    } else {
                        goBack();
                    }
                }
            }, { onlyOnce: false });
        } else {
            currentUser = null;
            currentUserProfile = null;
            const authRequiredScreens = ['sell-screen', 'chats-screen', 'my-ads-screen', 'account-screen', 'edit-ad-screen', 'settings-screen', 'chat-detail-screen', 'plans-screen', 'payment-screen', 'favorites-screen', 'mailbox-screen', 'transaction-history-screen', 'privacy-policy-screen', 'featured-ads-list-screen', 'fresh-ads-list-screen', 'most-popular-ads-list-screen', 'invite-screen', 'create-store-screen', 'monetization-screen', 'my-orders-screen', 'order-detail-screen'];
            if (authRequiredScreens.includes(historyStack[historyStack.length - 1])) {
                navigateTo('home-screen');
            }
            fetchAllAds(); 
            updateAccountScreenView(); 
            updateNotificationDots(false);
            if(orderListener) { orderListener(); orderListener = null; }
        }
    });
    
    // --- SELL FORM UTILITY ---
        function populateSellFormUserInfo() {
        if (currentUserProfile) {
            document.getElementById('sell-contact-name').value = currentUserProfile.storeName || currentUserProfile.username || '';
            document.getElementById('sell-contact-phone').value = currentUserProfile.phone || '';
            // Auto-check payment checkbox if saved in settings
            get(ref(db, `users/${currentUser.uid}/paymentInfo`)).then(snap => {
                if(snap.exists()) {
                    document.getElementById('sell-show-payment').checked = true;
                }
            });
        }
    }
    function resetSellForm() {
        document.getElementById('sell-title').value = ''; document.getElementById('sell-description').value = '';
        document.getElementById('sell-price').value = ''; document.getElementById('sell-category').selectedIndex = 0;
        document.getElementById('sell-brand-model').value = ''; document.getElementById('sell-condition').selectedIndex = 0;
        document.getElementById('sell-location-text').textContent = 'Select Location';
        document.getElementById('sell-location-text').classList.add('text-gray-500', 'dark:text-gray-400');
        document.getElementById('image-preview-container').innerHTML = ''; document.getElementById('sell-show-payment').checked = false;
        uploadedImageUrls = []; populateSellFormUserInfo();
    }

    // --- THEME & NAVIGATION ---
    document.getElementById('theme-toggle').addEventListener('click', () => { document.documentElement.classList.toggle('dark');});
    
    // Attaching functions to window to make them globally accessible from onclick attributes
    window.navigateTo = (screenId, isBack = false, params = null) => {
        const authRequiredScreens = ['sell-screen', 'chats-screen', 'my-ads-screen', 'account-screen', 'edit-ad-screen', 'settings-screen', 'chat-detail-screen', 'plans-screen', 'payment-screen', 'favorites-screen', 'mailbox-screen', 'transaction-history-screen', 'privacy-policy-screen', 'featured-ads-list-screen', 'fresh-ads-list-screen', 'most-popular-ads-list-screen', 'invite-screen', 'create-store-screen', 'monetization-screen', 'my-orders-screen', 'order-detail-screen'];
        if (authRequiredScreens.includes(screenId) && !currentUser) { 
            nextScreenAfterLogin = { screenId, params }; navigateTo('auth-screen'); return; 
        }
        
        if (screenId === 'sell-screen') resetSellForm();
        if (screenId === 'plans-screen') renderPlans();
        if (screenId === 'featured-ads-list-screen') renderFeaturedAdsList();
        if (screenId === 'fresh-ads-list-screen') renderFreshAdsList();
        if (screenId === 'most-popular-ads-list-screen') renderMostPopularAdsList();
        if (screenId === 'monetization-screen') renderMonetizationScreen();

        if (screenId === 'payment-screen') {
            renderPaymentScreen();
            if(params) {
                currentPurchaseDetails = { ...params };
                document.getElementById('payment-amount-text').textContent = `Rs ${params.price}`;
            }
        }
        
        if (chatListener && screenId !== 'chat-detail-screen') { chatListener(); chatListener = null; }
        
        if (!isBack && historyStack[historyStack.length - 1] !== screenId) {
            historyStack.push(screenId);
            history.pushState({ screen: screenId }, ``, `#${screenId}`);
        }

        allScreens.forEach(s => s.classList.remove('active'));
        const targetScreen = document.getElementById(screenId);
        if (targetScreen) {
            targetScreen.classList.add('active');
            if(targetScreen.querySelector('.main-content')) {
                targetScreen.querySelector('.main-content').scrollTop = 0;
            }
        }
        
        const specialScreens = ['product-detail-screen', 'sell-screen', 'edit-ad-screen', 'public-profile-screen', 'chat-detail-screen', 'payment-screen', 'pending-approval-screen', 'plans-screen', 'transaction-history-screen', 'auth-screen', 'settings-screen', 'favorites-screen', 'mailbox-screen', 'privacy-policy-screen', 'featured-ads-list-screen', 'fresh-ads-list-screen', 'most-popular-ads-list-screen', 'invite-screen', 'create-store-screen', 'monetization-screen', 'my-orders-screen', 'order-detail-screen'];
        const hideNav = specialScreens.includes(screenId);
        document.getElementById('main-nav').style.display = hideNav ? 'none' : 'flex';
        document.getElementById('nav-sell-button').style.display = hideNav ? 'none' : 'block';
        document.getElementById('product-detail-footer').style.display = screenId === 'product-detail-screen' ? 'block' : 'none';
        
        const navItems = document.querySelectorAll('#main-nav .nav-item');
        navItems.forEach(item => {
            item.classList.remove('text-accent'); item.classList.add('text-gray-500', 'dark:text-gray-400');
            item.querySelector('span').classList.remove('font-medium');
        });
        const activeNavItem = document.querySelector(`#main-nav .nav-item[data-target="${screenId}"]`);
        if (activeNavItem) {
            activeNavItem.classList.add('text-accent'); activeNavItem.classList.remove('text-gray-500', 'dark:text-gray-400');
            activeNavItem.querySelector('span').classList.add('font-medium');
        }

        if (screenId === 'account-screen') updateAccountScreenView();
        if (screenId === 'my-ads-screen') { renderMyAds(); switchMyAdsTab('active'); }
        if (screenId === 'my-orders-screen') {
            // Reset unread orders flag
            if(currentUser) {
                    update(ref(db, `users/${currentUser.uid}/notifications`), { unreadOrders: false });
            }
            renderMyOrders(); switchMyOrdersTab('buying'); 
        }
        if (screenId === 'chats-screen') renderChatList();
        if (screenId === 'settings-screen') renderSettingsScreen();
        if (screenId === 'favorites-screen') renderFavorites();
        if (screenId === 'transaction-history-screen') renderTransactionHistory();
        if (screenId === 'invite-screen') renderInviteScreen();
        if (screenId === 'mailbox-screen') { 
            renderMailbox(); localStorage.setItem('lastMailTimestamp', Date.now());
            updateNotificationDots(false);
        }
    };
    
    window.goBack = () => { if (historyStack.length > 1) { history.back(); }};
    
    window.addEventListener('popstate', (event) => {
        if (historyStack.length > 1) {
                historyStack.pop();
                const previousScreen = historyStack[historyStack.length - 1];
                navigateTo(previousScreen, true);
        }
    });

    // --- MODAL CONTROLS ---
    window.openModal = (modalId, targetId = null) => {
        if (modalId === 'help-center-modal') openHelpCenter();
        if (targetId) currentLocationTargetId = targetId;
        const modal = document.getElementById(modalId);
        if(modalId === 'screenshot-preview-modal') {
            modal.classList.remove('hidden');
            return;
        }
        const modalContent = modal.querySelector('div[id$="-content"]');
        modal.classList.remove('hidden');
        setTimeout(() => { modalContent.classList.remove('translate-y-full'); }, 10);
    };
    window.closeModal = (modalId) => {
        const modal = document.getElementById(modalId);
        if(modalId === 'screenshot-preview-modal') {
            modal.classList.add('hidden');
            return;
        }
        const modalContent = modal.querySelector('div[id$="-content"]');
        modalContent.classList.add('translate-y-full');
        setTimeout(() => { modal.classList.add('hidden'); }, 300);
    };
    
    window.openScreenshotPreview = (url) => {
        document.getElementById('screenshot-preview-img').src = url;
        openModal('screenshot-preview-modal');
    }

    // --- DYNAMIC DATA & DEFAULTS ---
    const defaultCategories = [
        { name: 'Mobiles', icon: 'bi-phone-fill' }, { name: 'Vehicles', icon: 'bi-car-front-fill' },
        { name: 'Property', icon: 'bi-house-door-fill' }, { name: 'Electronics', icon: 'bi-pc-display-horizontal' },
        { name: 'Home Appliances', icon: 'bi-plug-fill' }, { name: 'Furniture', icon: 'bi-lamp-fill' },
        { name: 'Fashion', icon: 'bi-person-standing-dress' }, { name: 'Pets', icon: 'bi-bug-fill' },
        { name: 'Bikes', icon: 'bi-bicycle' }, { name: 'Services', icon: 'bi-tools' },
        { name: 'Cameras', icon: 'bi-camera-reels-fill' }, { name: 'Watches', icon: 'bi-watch' },
        { name: 'Books & Sports', icon: 'bi-book-fill' }, { name: 'Kids', icon: 'bi-balloon-heart-fill' }
    ];
    async function fetchAndPopulateConfig() {
        const promotionsContainer = document.getElementById('home-promotions-container');
        promotionsContainer.innerHTML = '<div class="w-full h-full skeleton"></div>';

        const configRef = ref(db, 'config');
        const snapshot = await get(configRef);
        const config = snapshot.exists() ? snapshot.val() : {};

        if (config.promotions && config.promotions.length > 0) {
            promotionsContainer.innerHTML = `<div class="slider-wrapper">${config.promotions.map(p => `<div class="slider-slide"><img src="${p.imageUrl}" class="w-full h-full object-cover" alt="Promotion"></div>`).join('')}</div>`;
            if (config.promotions.length > 1) initSlider(promotionsContainer);
        } else {
                promotionsContainer.innerHTML = `<img src="https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?q=80&w=1000" class="w-full h-full object-cover" alt="Featured Promotion">`;
        }

        let finalCategories = [...defaultCategories];
        if (config.categories) {
            const defaultNames = new Set(defaultCategories.map(c => c.name));
            const adminCategories = config.categories.filter(c => !defaultNames.has(c.name));
            finalCategories = [...finalCategories, ...adminCategories];
        }
        allCategoriesData = finalCategories; 
        populateCategories(finalCategories);
        populateStoreCategorySelector(finalCategories);


        if (config.brands) {
            document.getElementById('brands-datalist').innerHTML = config.brands.map(b => `<option value="${b}"></option>`).join('');
        }
        populateListFromConfig(config.brands, 'brand-list-container', 'selectBrand');
        populateListFromConfig(config.cities, 'city-list-container', 'selectCity');
    }
    function populateCategories(categories) {
        const container = document.getElementById('home-category-container');
        const sellSelect = document.getElementById('sell-category');
        const editSelect = document.getElementById('edit-category');
        container.innerHTML = `<div class="text-center flex-shrink-0 w-16 category-item active" onclick="applyCategoryFilter('All', this)"><div class="w-12 h-12 bg-accent rounded-full flex items-center justify-center mx-auto mb-1"><i class="bi bi-grid-fill text-white text-2xl"></i></div><span class="text-xs font-medium text-gray-700 dark:text-gray-300">All</span></div>`;
        sellSelect.innerHTML = `<option disabled selected>Select a category</option>`; editSelect.innerHTML = '';
        categories.forEach(cat => {
            const iconClass = cat.icon || 'bi-tag-fill';
            container.innerHTML += `<div class="text-center flex-shrink-0 w-16 category-item" onclick="applyCategoryFilter('${cat.name}', this)"><div class="w-12 h-12 bg-light-surface dark:bg-dark-surface rounded-full flex items-center justify-center mx-auto mb-1"><i class="bi ${iconClass} text-accent text-2xl"></i></div><span class="text-xs text-gray-600 dark:text-gray-400">${cat.name}</span></div>`;
            sellSelect.innerHTML += `<option>${cat.name}</option>`; editSelect.innerHTML += `<option>${cat.name}</option>`;
        });
    }
    function populateListFromConfig(items, containerId, selectFunction) {
        if (!items) return;
        const container = document.getElementById(containerId);
        const allOption = containerId.includes('city') ? 'All Pakistan' : 'All Brands';
        container.innerHTML = `<li class="p-3 cursor-pointer hover:bg-gray-200 dark:hover:bg-dark-surface dark:text-gray-200" onclick="${selectFunction}('${allOption}')">${allOption}</li>`;
        items.forEach(item => { container.innerHTML += `<li class="p-3 cursor-pointer hover:bg-gray-200 dark:hover:bg-dark-surface dark:text-gray-200" onclick="${selectFunction}('${item}')">${item}</li>`; });
    }
    
    // --- LOCATION SERVICES ---
    window.getCurrentLocation = (targetId) => {
        if (!navigator.geolocation) return showToast("Geolocation is not supported.", "error");
        const targetElement = document.getElementById(targetId); targetElement.textContent = "Fetching...";
        navigator.geolocation.getCurrentPosition(
            (position) => { targetElement.textContent = `Near You`; targetElement.classList.remove('text-gray-500', 'dark:text-gray-400'); },
            () => { targetElement.textContent = "Select Location"; showToast("Unable to retrieve location.", "error"); }
        );
    };
    
    window.selectCity = (cityName) => {
        if(currentLocationTargetId === 'home-location-filter-text') { currentFilters.location = cityName; renderFilteredAds(); }
        document.getElementById(currentLocationTargetId).textContent = cityName;
        document.getElementById(currentLocationTargetId).classList.remove('text-gray-500', 'dark:text-gray-400');
        closeModal('city-selection-screen');
    };
    window.selectBrand = (brandName) => {
        currentFilters.brand = brandName; document.getElementById('home-brand-filter-text').textContent = brandName;
        closeModal('brand-selection-screen'); renderFilteredAds();
    };
    window.filterList = (inputId, containerId) => {
        const filter = document.getElementById(inputId).value.toUpperCase(); const ul = document.getElementById(containerId);
        const li = ul.getElementsByTagName('li');
        for (let i = 0; i < li.length; i++) { li[i].style.display = li[i].textContent.toUpperCase().includes(filter) ? "" : "none"; }
    };

    // --- AUTHENTICATION & REFERRAL ---
    const showAuthStatus=(f,m,t='error')=>{const s=document.getElementById(`${f}-status`);s.textContent=m;s.className=t==='error'?'text-center mt-4 text-sm h-4 text-red-500':'text-center mt-4 text-sm h-4 text-green-500'};
    window.switchAuthForm=f=>{document.getElementById('login-form-container').classList.toggle('hidden',f!=='login');document.getElementById('signup-form-container').classList.toggle('hidden',f!=='signup');document.getElementById('auth-login-btn').classList.toggle('active',f==='login');document.getElementById('auth-signup-btn').classList.toggle('active',f==='signup')};
    window.handleLogin=async()=>{const e=document.getElementById('login-email').value.trim(),p=document.getElementById('login-password').value.trim(),b=document.getElementById('login-submit-btn');if(!e||!p){showAuthStatus('login','Please fill in all fields.');return}b.disabled=true;b.textContent='Logging in...';showAuthStatus('login','','success');try{await signInWithEmailAndPassword(auth,e,p)}catch(err){showAuthStatus('login',err.message)}finally{b.disabled=false;b.textContent='Login'}};
    
    async function applyReferralReward(referralCode) {
        if (!referralCode) return;
        const usersRef = ref(db, 'users');
        const referrerQuery = query(usersRef, orderByChild('referralCode'), equalTo(referralCode.toUpperCase()));
        const snapshot = await get(referrerQuery);

        if (snapshot.exists()) {
            const referrerId = Object.keys(snapshot.val())[0];
            const rewardsSnap = await get(ref(db, 'config/referralRewards'));
            if (rewardsSnap.exists()) {
                const rewards = rewardsSnap.val();
                const updates = {};
                if (rewards.adCredits > 0) updates.adCredits = increment(rewards.adCredits);
                if (rewards.boostCredits > 0) updates.boostCredits = increment(rewards.boostCredits);
                
                if (Object.keys(updates).length > 0) {
                    await update(ref(db, `users/${referrerId}`), updates);
                        await push(ref(db, `users/${referrerId}/transactions`), { 
                        type: 'referral_reward', 
                        description: `Reward for referring a new user.`, 
                        details: `+${rewards.adCredits || 0} Ads, +${rewards.boostCredits || 0} Boosts`,
                        timestamp: Date.now() 
                    });
                }
            }
        }
    }
    
    window.handleGoogleAuth = async () => {
        const provider = new GoogleAuthProvider();
        try {
            const result = await signInWithPopup(auth, provider);
            const user = result.user;
            
            const userRef = ref(db, 'users/' + user.uid);
            const snapshot = await get(userRef);

            if (!snapshot.exists()) {
                const freePlanSnap = await get(ref(db, 'config/freeUserPlan'));
                const initialCredits = freePlanSnap.exists() ? freePlanSnap.val().initialAds : 4;
                const referralCode = user.uid.substring(0, 8).toUpperCase();

                await set(userRef, {
                    username: user.displayName, email: user.email, phone: user.phoneNumber || '', uid: user.uid, avatar: user.photoURL,
                    memberSince: new Date().toISOString(), adCredits: initialCredits, boostCredits: 0, lastCreditReset: Date.now(),
                    status: 'active', isVerified: false, whatsAppUnlocked: false, referralCode: referralCode, storeSetupSkipped: false, totalLikes: 0, isMonetized: false, monetizationApplied: false, totalOrdersCompleted: 0, trustScore: 0
                });
                showToast('Welcome to Reoffy Pakistan!', 'success');
                navigateTo('create-store-screen');
            } else {
                    goBack();
            }
        } catch (error) {
            console.error("Google Auth Error: ", error);
            showToast('Google Sign-In failed. Please try again.', 'error');
        }
    };

    window.handleSignup = async () => {
        const u = document.getElementById('signup-username').value.trim(), e = document.getElementById('signup-email').value.trim(),
            p = document.getElementById('signup-number').value.trim(), pw = document.getElementById('signup-password').value.trim(),
            refCode = document.getElementById('signup-referral-code').value.trim(), b = document.getElementById('signup-submit-btn');
        if (!u || !e || !p || !pw) { showAuthStatus('signup', 'Please fill in all fields except referral code.'); return }
        
        b.disabled = true; b.textContent = 'Signing up...'; showAuthStatus('signup', '', 'success');
        try {
            const s = await get(ref(db, 'config/freeUserPlan')), c = s.exists() ? s.val().initialAds : 4;
            const uc = await createUserWithEmailAndPassword(auth, e, pw), user = uc.user, a = `https://i.pravatar.cc/150?u=${user.uid}`;
            const referralCode = user.uid.substring(0, 8).toUpperCase();
            await updateProfile(user, { displayName: u, photoURL: a });
            
            await set(ref(db, 'users/' + user.uid), {
                username: u, email: e, phone: p, uid: user.uid, avatar: a, memberSince: new Date().toISOString(),
                adCredits: c, boostCredits: 0, lastCreditReset: Date.now(), status: 'active', isVerified: false, whatsAppUnlocked: false, referralCode: referralCode, storeSetupSkipped: false, totalLikes: 0, isMonetized: false, monetizationApplied: false, totalOrdersCompleted: 0, trustScore: 0
            });

            if (p) {
                await set(ref(db, 'newUsersWithPhone/' + user.uid), {
                    uid: user.uid, username: u, phone: p, timestamp: Date.now(), status: 'pending'
                });
            }
            
            if(refCode) {
                await applyReferralReward(refCode);
                const usersRef = ref(db, 'users');
                const referrerQuery = query(usersRef, orderByChild('referralCode'), equalTo(refCode.toUpperCase()));
                const snapshot = await get(referrerQuery);
                if (snapshot.exists()) {
                    const referrerId = Object.keys(snapshot.val())[0];
                    await set(ref(db, `users/${referrerId}/invitedUsers/${user.uid}`), true);
                }
            }
            navigateTo('create-store-screen');
        } catch (err) { showAuthStatus('signup', err.message) 
        } finally { b.disabled = false; b.textContent = 'Sign Up' }
    };

    window.handleLogout=()=>{if(confirm('Are you sure you want to logout?'))signOut(auth).then(()=>navigateTo('home-screen')).catch(e=>showToast(e.message, 'error'))};

    // --- ACCOUNT & SETTINGS ---
    function updateAccountScreenView() {
        const c = document.getElementById('account-screen');
        if (currentUser && currentUserProfile) {
            let badgeHTML = '';
            if (currentUserProfile.isMonetized) {
                badgeHTML = `<div class="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2 bg-yellow-400 text-white rounded-full flex items-center justify-center w-6 h-6 border-2 border-light-surface dark:border-dark-bg"><i class="bi bi-patch-check-fill text-base"></i></div>`;
            } else if (currentUserProfile.isVerified) {
                badgeHTML = `<div class="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2 bg-blue-500 text-white rounded-full flex items-center justify-center w-6 h-6 border-2 border-light-surface dark:border-dark-bg"><i class="bi bi-patch-check-fill text-base"></i></div>`;
            }
            const avatarHTML = `<div class="relative"><div class="p-1 rounded-full"><img src="${currentUserProfile.avatar}" alt="User" class="w-16 h-16 rounded-full object-cover"></div>${badgeHTML}</div>`;
            
            const whatsAppStatusHTML = currentUserProfile.whatsAppUnlocked ? `<div class="flex items-center text-xs mt-2 text-green-600 dark:text-green-400 font-semibold bg-green-100 dark:bg-green-900 px-2 py-1 rounded-full"><i class="bi bi-whatsapp mr-1.5"></i>WhatsApp Enabled</div>` : '';
            let promptBanner = '';
            if (!currentUserProfile.storeName) {
                promptBanner = `<div class="px-4 pt-4"><div class="bg-blue-100 dark:bg-blue-900 border border-blue-300 dark:border-blue-700 text-blue-800 dark:text-blue-200 p-3 rounded-lg flex items-center justify-between cursor-pointer" onclick="navigateTo('create-store-screen')"><div><h4 class="font-bold">Create Your Store!</h4><p class="text-xs">Build trust and sell more effectively.</p></div><i class="bi bi-chevron-right text-lg"></i></div></div>`;
            }
            const displayNameHTML = currentUserProfile.storeName ? `<h2 class="text-2xl font-bold">${currentUserProfile.storeName}</h2><p class="text-sm text-gray-500 dark:text-gray-400 mt-1">@${currentUserProfile.username}</p>` : `<h2 class="text-2xl font-bold">${currentUserProfile.username}</h2>`;
            
            // Order Notification Dot
            let orderDotHTML = '';
            if(currentUserProfile.notifications && currentUserProfile.notifications.unreadOrders) {
                orderDotHTML = `<span class="bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full ml-auto">NEW</span>`;
            } else {
                    orderDotHTML = `<i class="bi bi-chevron-right ml-auto"></i>`;
            }

            c.innerHTML = `<main class="main-content no-scrollbar pb-24 dark:bg-dark-bg"><header class="p-4 flex items-center justify-between sticky top-0 bg-light-surface/80 dark:bg-dark-bg/80 backdrop-blur-sm z-20 border-b border-light-border dark:border-dark-border"><h1 class="text-xl font-bold">My Account</h1></header><div class="p-4 flex items-center space-x-4">${avatarHTML}<div class="cursor-pointer" onclick="viewPublicProfile('${currentUser.uid}')">${displayNameHTML}<p class="text-sm text-accent font-semibold mt-2">Visit Your Store &rarr;</p></div></div>${promptBanner}<div class="px-4 pt-4 space-y-3"><div class="bg-gradient-to-r from-accent to-emerald-600 text-white p-4 rounded-lg cursor-pointer shadow-lg" onclick="navigateTo('plans-screen')"><h3 class="font-extrabold text-lg">Buy Discounted Packages</h3><p class="text-sm mt-1">Get More Ad Listings & Boosts!</p></div></div><div class="p-4 mt-2 space-y-1"><div class="flex items-center p-3 hover:bg-gray-200 dark:hover:bg-dark-surface rounded-lg cursor-pointer" onclick="navigateTo('monetization-screen')"><i class="bi bi-currency-dollar text-xl text-accent w-8"></i><p class="font-semibold ml-4">Monetization</p><i class="bi bi-chevron-right ml-auto"></i></div><div class="flex items-center p-3 hover:bg-gray-200 dark:hover:bg-dark-surface rounded-lg cursor-pointer" onclick="navigateTo('my-orders-screen')"><i class="bi bi-box-seam text-xl text-accent w-8"></i><p class="font-semibold ml-4">My Orders</p>${orderDotHTML}</div><div class="flex items-center p-3 hover:bg-gray-200 dark:hover:bg-dark-surface rounded-lg cursor-pointer" onclick="navigateTo('my-ads-screen')"><i class="bi bi-file-earmark-text-fill text-xl text-accent w-8"></i><p class="font-semibold ml-4">My Ads</p><i class="bi bi-chevron-right ml-auto"></i></div><div class="flex items-center p-3 hover:bg-gray-200 dark:hover:bg-dark-surface rounded-lg cursor-pointer" onclick="navigateTo('favorites-screen')"><i class="bi bi-star-fill text-xl text-accent w-8"></i><p class="font-semibold ml-4">Favorite Ads</p><i class="bi bi-chevron-right ml-auto"></i></div><div class="flex items-center p-3 hover:bg-gray-200 dark:hover:bg-dark-surface rounded-lg cursor-pointer" onclick="navigateTo('invite-screen')"><i class="bi bi-people-fill text-xl text-accent w-8"></i><p class="font-semibold ml-4">Invite Friends</p><i class="bi bi-chevron-right ml-auto"></i></div><div class="flex items-center p-3 hover:bg-gray-200 dark:hover:bg-dark-surface rounded-lg cursor-pointer" onclick="navigateTo('mailbox-screen')"><i class="bi bi-envelope-fill text-xl text-accent w-8"></i><p class="font-semibold ml-4">Mailbox</p><span id="mailbox-menu-dot" class="w-2.5 h-2.5 bg-red-500 rounded-full ml-2 hidden border-2 border-white dark:border-dark-surface"></span><i class="bi bi-chevron-right ml-auto"></i></div><div class="flex items-center p-3 hover:bg-gray-200 dark:hover:bg-dark-surface rounded-lg cursor-pointer" onclick="navigateTo('transaction-history-screen')"><i class="bi bi-receipt-cutoff text-xl text-accent w-8"></i><p class="font-semibold ml-4">Transaction History</p><i class="bi bi-chevron-right ml-auto"></i></div><div class="flex items-center p-3 hover:bg-gray-200 dark:hover:bg-dark-surface rounded-lg cursor-pointer" onclick="openModal('help-center-modal')"><i class="bi bi-question-circle-fill text-xl text-accent w-8"></i><p class="font-semibold ml-4">Help Center</p><i class="bi bi-chevron-right ml-auto"></i></div><div class="flex items-center p-3 hover:bg-gray-200 dark:hover:bg-dark-surface rounded-lg cursor-pointer" onclick="navigateTo('privacy-policy-screen')"><i class="bi bi-shield-lock-fill text-xl text-accent w-8"></i><p class="font-semibold ml-4">Privacy Policy</p><i class="bi bi-chevron-right ml-auto"></i></div><div class="flex items-center p-3 hover:bg-gray-200 dark:hover:bg-dark-surface rounded-lg cursor-pointer" onclick="navigateTo('settings-screen')"><i class="bi bi-gear-fill text-xl text-accent w-8"></i><p class="font-semibold ml-4">Settings</p><i class="bi bi-chevron-right ml-auto"></i></div><div class="flex items-center p-3 hover:bg-gray-200 dark:hover:bg-dark-surface rounded-lg cursor-pointer" onclick="handleLogout()"><i class="bi bi-box-arrow-right text-xl text-red-500 w-8"></i><p class="font-semibold text-red-500 ml-4">Logout</p></div></div></main>`;
            checkForNewMail();
        } else {
            c.innerHTML = '<div class="h-screen flex flex-col justify-center items-center text-center p-4"><h1 class="text-xl font-bold mb-4">Welcome to Reoffy Pakistan</h1><p>Please log in or sign up to continue.</p><button onclick="navigateTo(\'auth-screen\')" class="mt-6 bg-accent text-white font-bold py-3 px-8 rounded-lg">Login / Sign Up</button></div>'
        }
    }

    async function renderSettingsScreen(){
        if(!currentUserProfile) return;
        
        document.getElementById('settings-storename').value=currentUserProfile.storeName||'';
        document.getElementById('settings-store-desc').value=currentUserProfile.storeDescription||''; // Populate Description
        document.getElementById('settings-username').value=currentUserProfile.username||'';
        document.getElementById('settings-email').value=currentUserProfile.email||'';
        document.getElementById('settings-phone').value=currentUserProfile.phone||'';
        
        // Populate Store Categories (Similar to creation screen)
        const userCategories = new Set(currentUserProfile.storeCategories || []);
        const container = document.getElementById('settings-category-selector');
        if(allCategoriesData && allCategoriesData.length > 0) {
                container.innerHTML = allCategoriesData.map(cat => 
                `<button class="settings-category-btn w-full text-left p-2 bg-light-surface dark:bg-dark-surface rounded-lg border dark:border-dark-border text-sm font-medium flex items-center ${userCategories.has(cat.name) ? 'active' : ''}" onclick="toggleSettingsCategory(this)">
                    <i class="bi ${cat.icon || 'bi-tag-fill'} mr-2 text-gray-500"></i>
                    <span>${cat.name}</span>
                </button>`
            ).join('');
        }
        
        const p=ref(db,`users/${currentUser.uid}/paymentInfo`),s=await get(p);
        if(s.exists()){
            const d=s.val();
            document.getElementById('easypaisa-name').value=d.easypaisa?.name||'';
            document.getElementById('easypaisa-number').value=d.easypaisa?.number||'';
            document.getElementById('jazzcash-name').value=d.jazzcash?.name||'';
            document.getElementById('jazzcash-number').value=d.jazzcash?.number||''
        }
    }
    
    window.toggleSettingsCategory = (element) => { element.classList.toggle('active'); };

    window.savePersonalInformation=async()=>{
        if(!currentUser)return showToast("Please log in.", "error");
        const sn=document.getElementById('settings-storename').value.trim();
        const sd=document.getElementById('settings-store-desc').value.trim(); // Get Description
        const n=document.getElementById('settings-username').value.trim();
        const p=document.getElementById('settings-phone').value.trim();
        
        // Get Selected Categories
        const selectedCategoryNodes = document.querySelectorAll('#settings-category-selector .settings-category-btn.active span');
        const selectedCategories = Array.from(selectedCategoryNodes).map(span => span.textContent);

        if(!n || !sn)return showToast("Username and Store Name cannot be empty.", "error");
        
        try{
            await updateProfile(auth.currentUser,{displayName:n});
            await update(ref(db,`users/${currentUser.uid}`),{
                username:n,
                storeName:sn,
                storeDescription:sd, // Save Description
                storeCategories:selectedCategories, // Save Categories
                phone:p
            });
            showToast("Information saved!", "success");
        }catch(e){
            showToast("Failed to save: "+e.message, "error")
        }
    };
    
    window.savePaymentDetails=async()=>{if(!currentUser)return showToast("Please log in.", "error");const d={easypaisa:{name:document.getElementById('easypaisa-name').value.trim(),number:document.getElementById('easypaisa-number').value.trim()},jazzcash:{name:document.getElementById('jazzcash-name').value.trim(),number:document.getElementById('jazzcash-number').value.trim()}};try{await update(ref(db,`users/${currentUser.uid}/paymentInfo`),d);showToast("Payment details saved!", "success")}catch(e){showToast("Failed to save: "+e.message, "error")}};
    
    // --- STORE CREATION ---
    function populateStoreCategorySelector(categories) {
        const container = document.getElementById('store-category-selector');
        if (!container || !categories) return;
        container.innerHTML = categories.map(cat => 
            `<button class="store-category-btn w-full text-left p-2 bg-light-surface dark:bg-dark-surface rounded-lg border dark:border-dark-border text-sm font-medium flex items-center" onclick="toggleCategory(this)">
                <i class="bi ${cat.icon || 'bi-tag-fill'} mr-2 text-accent"></i>
                <span>${cat.name}</span>
            </button>`
        ).join('');
    }
    window.toggleCategory = (element) => { element.classList.toggle('active'); };

    window.handleStoreAvatarSelection = async (event) => {
        const file = event.target.files[0];
        if (!file) return;
        const preview = document.getElementById('store-avatar-preview');
        preview.src = URL.createObjectURL(file); 
        showToast("Uploading picture...", "success", 15000); 
        try {
            const { url } = await uploadImageToImgBB(file);
            uploadedAvatarUrl = url;
            showToast("Picture uploaded successfully!", "success");
        } catch (err) {
            showToast("Upload failed, a default picture will be used.", "error");
            uploadedAvatarUrl = null;
        }
    };

    window.skipStoreCreation = async () => {
        if (!currentUser) return navigateTo('home-screen');
        try {
            await update(ref(db, `users/${currentUser.uid}`), { storeSetupSkipped: true });
            navigateTo('home-screen');
        } catch (e) {
            showToast("An error occurred. Please try again.", "error");
            console.error(e);
        }
    }

    window.handleStoreCreation = async () => {
        if (!currentUser) return showToast("You must be logged in.", "error");

        const storeName = document.getElementById('store-name').value.trim();
        const storeDescription = document.getElementById('store-description').value.trim();
        const whatsappNumber = document.getElementById('store-whatsapp').value.trim();
        
        const easypaisaName = document.getElementById('store-easypaisa-name').value.trim();
        const easypaisaNumber = document.getElementById('store-easypaisa-number').value.trim();
        const jazzcashName = document.getElementById('store-jazzcash-name').value.trim();
        const jazzcashNumber = document.getElementById('store-jazzcash-number').value.trim();

        if (!storeName) { return showToast("Store Name is required.", "error"); }

        const selectedCategoryNodes = document.querySelectorAll('#store-category-selector .store-category-btn.active span');
        const selectedCategories = Array.from(selectedCategoryNodes).map(span => span.textContent);

        if (selectedCategories.length === 0) { return showToast("Please select at least one store category.", "error"); }

        const updateData = {
            storeName: storeName, storeDescription: storeDescription, storeCategories: selectedCategories,
            phone: whatsappNumber || currentUserProfile.phone || '', storeSetupSkipped: false
        };
        
        if (uploadedAvatarUrl) {
            updateData.avatar = uploadedAvatarUrl;
        }

        const paymentInfo = {};
        if (easypaisaName && easypaisaNumber) { paymentInfo.easypaisa = { name: easypaisaName, number: easypaisaNumber }; }
        if (jazzcashName && jazzcashNumber) { paymentInfo.jazzcash = { name: jazzcashName, number: jazzcashNumber }; }
        if (Object.keys(paymentInfo).length > 0) { updateData.paymentInfo = paymentInfo; }

        try {
            if (uploadedAvatarUrl) {
                await updateProfile(auth.currentUser, { photoURL: uploadedAvatarUrl });
            }
            await update(ref(db, `users/${currentUser.uid}`), updateData);
            uploadedAvatarUrl = null; 
            showToast("Your store has been created!", "success");
            navigateTo('home-screen');
        } catch (e) {
            showToast("Failed to create store: " + e.message, "error");
            console.error(e);
        }
    };

    // --- INVITE & REFERRAL SCREEN ---
    async function renderInviteScreen() {
        if (!currentUserProfile) return;
        document.getElementById('referral-code-display').textContent = currentUserProfile.referralCode || 'No Code';

        const statsContainer = document.getElementById('invite-stats-container');
        statsContainer.innerHTML = '<div class="loader mx-auto"></div>';

        const usersInvited = currentUserProfile.invitedUsers ? Object.keys(currentUserProfile.invitedUsers).length : 0;
        
        const transRef = ref(db, `users/${currentUser.uid}/transactions`);
        const transSnap = await get(transRef);
        let rewardsEarned = 0;
        if (transSnap.exists()) {
            Object.values(transSnap.val()).forEach(t => {
                if (t.type === 'referral_reward') {
                    rewardsEarned++; 
                }
            });
        }

        statsContainer.innerHTML = `
            <div>
                <p class="text-3xl font-bold text-accent">${usersInvited}</p>
                <p class="text-sm text-gray-500 mt-1">Users Invited</p>
            </div>
            <div>
                <p class="text-3xl font-bold text-accent">${rewardsEarned}</p>
                <p class="text-sm text-gray-500 mt-1">Rewards Earned</p>
            </div>
        `;
    }
    window.copyReferralCode = () => {
        if (!currentUserProfile || !currentUserProfile.referralCode) return;
        navigator.clipboard.writeText(currentUserProfile.referralCode).then(() => {
            showToast('Referral code copied!', 'success');
        });
    };
    window.copyReferralLink = () => {
        if (!currentUserProfile || !currentUserProfile.referralCode) return;
        const link = `${window.location.origin}${window.location.pathname}?ref=${currentUserProfile.referralCode}`;
        navigator.clipboard.writeText(link).then(() => {
            showToast('Referral link copied!', 'success');
        });
    };

    // --- IMAGE UPLOAD & AD POSTING ---
    const uploadImageToImgBB=(f,p)=>{const s=p?document.getElementById(`status_${p}`):null,i=p?document.getElementById(`icon_${p}`):null;if(s)s.textContent='Uploading...';if(i)i.innerHTML=`<div class="mini-loader"></div>`;return new Promise((res,rej)=>{const d=new FormData();d.append('image',f);fetch(`https://api.imgbb.com/1/upload?key=${IMGBB_API_KEY}`,{method:'POST',body:d}).then(r=>r.json()).then(r=>{if(r.success){if(s)s.textContent='Uploaded!';if(i)i.innerHTML=`<i class="bi bi-check-circle-fill text-green-500"></i>`;res({url:r.data.url,previewId:p})}else{throw new Error(r.error?.message||'Upload failed')}}).catch(e=>{if(s)s.textContent='Failed!';if(i)i.innerHTML=`<i class="bi bi-exclamation-triangle-fill text-red-500"></i>`;rej({error:e,previewId:p})})})};document.getElementById('image-upload-input').addEventListener('change',e=>{const f=Array.from(e.target.files);if(uploadedImageUrls.length+f.length>5){showToast('You can only upload a maximum of 5 images.', 'error');e.target.value='';return}f.forEach(file=>{const p=`preview_${Date.now()}_${Math.random()}`,r=new FileReader();r.onload=e=>{addPreviewImage(e.target.result,p);uploadImageToImgBB(file,p).then(res=>{uploadedImageUrls.push({url:res.url,previewId:res.previewId})}).catch(err=>{console.error("Upload to ImgBB failed for ad image.",err);showToast("Image upload failed.", 'error');removeImage(p)})};r.readAsDataURL(file)});e.target.value=''});
    function addPreviewImage(s,p){const d=document.createElement('div');d.className='relative group';d.id=p;d.innerHTML=`<img src="${s}" class="w-full h-24 object-cover rounded-lg"><div class="absolute bottom-0 left-0 right-0 bg-black/70 text-white text-xs p-1 flex items-center justify-center space-x-1 rounded-b-lg"><span id="icon_${p}"></span><span id="status_${p}">Waiting...</span></div><div onclick="removeImage('${p}')" class="absolute top-1 right-1 bg-black/60 text-white rounded-full w-5 h-5 flex items-center justify-center cursor-pointer opacity-0 group-hover:opacity-100"><i class="bi bi-x-lg text-xs"></i></div>`;document.getElementById('image-preview-container').appendChild(d)}
    window.removeImage=p=>{document.getElementById(p)?.remove();uploadedImageUrls=uploadedImageUrls.filter(i=>i.previewId!==p)};async function checkAndResetMonthlyCredits(){if(!currentUserProfile)return;const s=await get(ref(db,'config/freeUserPlan'));if(!s.exists())return;const{monthlyAds:m,canBeUnlimited:u}=s.val();if(u&&currentUserProfile.adCredits===-1)return;const l=currentUserProfile.lastCreditReset||0;if(Date.now()-l>2592e6){await update(ref(db,`users/${currentUser.uid}`),{adCredits:m,lastCreditReset:Date.now()});showToast(`Monthly credits reset to ${m}.`, 'success')}}
    
    window.postNewAd = async () => {
        if (!currentUser || !currentUserProfile) return showToast('Please log in to post an ad.', 'error');
        if (!currentUserProfile.storeName) return showToast('Please create your store first from the Account page to post ads.', 'error');
        await checkAndResetMonthlyCredits();
        
        const userSnapshot = await get(ref(db, `users/${currentUser.uid}`));
        const latestUserProfile = userSnapshot.val();

        if (document.querySelector('.mini-loader')) return showToast('Wait for images to upload.', 'error');
        if (uploadedImageUrls.length === 0) return showToast('Please upload at least one image.', 'error');
        
        const t = document.getElementById('sell-title').value.trim(), d = document.getElementById('sell-description').value.trim(), p = document.getElementById('sell-price').value.trim(), c = document.getElementById('sell-category').value, loc = document.getElementById('sell-location-text').textContent.trim(), b = document.getElementById('sell-brand-model').value.trim(), cond = document.getElementById('sell-condition').value, showPayment = document.getElementById('sell-show-payment').checked;
        
        if (!t || !p || c === 'Select a category' || loc === 'Select Location' || loc === 'Fetching...') return showToast("Please fill all required fields (*).", "error");

        const hasCredits = latestUserProfile.adCredits === -1 || latestUserProfile.adCredits > 0;
        const adStatus = hasCredits ? 'active' : 'inactive';

        try {
            const a = {
                uid: currentUser.uid, title: t, description: d, price: p, category: c, location: loc, brand: b, condition: cond, 
                images: uploadedImageUrls.map(i => i.url), mainImage: uploadedImageUrls[0].url, 
                timestamp: Date.now(), isFeatured: false, status: adStatus, showPaymentDetails: showPayment, visitors: 0, favoritesCount: 0
            };
            const newAdRef = push(ref(db, 'ads'));
            await set(newAdRef, a);

            if (hasCredits && latestUserProfile.adCredits !== -1) {
                    await update(ref(db, `users/${currentUser.uid}`), { adCredits: increment(-1) });
            }
            
            const logMsg = hasCredits ? 'Ad posted successfully!' : 'No credits left. Ad saved as inactive.';
            const logDetails = hasCredits ? '-1 Ad Credit' : '0 Credits';
            const logType = hasCredits ? 'ad_post' : 'ad_pending';

            await logTransaction(logType, `Posted ad: "${t}"`, logDetails);
            showToast(logMsg, 'success');
            navigateTo('my-ads-screen');

        } catch (e) {
            showToast("Failed to post ad: " + e.message, 'error');
        }
    };

    // --- TIME FORMATTING (UPDATED) ---
    function formatTimeAgo(t) {
        const n = Date.now(), s = Math.floor((n - t) / 1000);
        if (s < 60) return "Just now";
        const m = Math.floor(s / 60);
        if (m < 60) return `${m}m ago`;
        const h = Math.floor(m / 60);
        if (h < 24) return `${h}h ago`;
        const d = Math.floor(h / 24);
        if (d < 30) return `${d}d ago`;
        const mo = Math.floor(d / 30);
        if (mo < 12) return `${mo} Month${mo > 1 ? 's' : ''} ago`;
        const y = Math.floor(mo / 12);
        return `${y} Year${y > 1 ? 's' : ''} ago`;
    }
    
    function createProductCardHTML(ad) {
        const action = `viewProductDetail('${ad.id}')`;
        const isLiked = currentUser && ad.likedBy?.[currentUser.uid];
        const likeIconClass = isLiked ? 'bi bi-heart-fill text-red-500' : 'bi bi-heart';
        const badgeColor = ad.badge?.color || 'bg-red-500';
        const priceText = parseInt(ad.price) > 0 ? `Rs ${parseInt(ad.price).toLocaleString()}` : 'Free';

        return `
            <div class="bg-light-surface dark:bg-dark-surface rounded-lg shadow-md overflow-hidden flex flex-col">
                <div class="relative">
                    <img src="${ad.mainImage}" alt="${ad.title}" class="w-full h-32 object-cover cursor-pointer" onclick="${action}">
                    ${ad.isFeatured ? '<div class="absolute top-1.5 left-1.5 bg-yellow-400 text-black text-[10px] font-bold px-1.5 py-0.5 rounded">Featured</div>' : ''}
                    ${ad.badge ? `<div class="absolute top-1.5 right-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded text-white ${badgeColor}">${ad.badge.text}</div>` : ''}
                </div>
                    <div class="p-2 flex flex-col flex-grow">
                        <div class="flex justify-between items-start">
                        <p class="font-bold text-base text-accent cursor-pointer" onclick="${action}">${priceText}</p>
                        <i id="like-icon-${ad.id}" class="${likeIconClass} text-xl cursor-pointer" onclick="toggleAdLike(event, '${ad.id}')"></i>
                        </div>
                    <h3 class="font-semibold text-sm truncate mt-1 cursor-pointer" onclick="${action}">${ad.title}</h3>
                    <div class="flex-grow"></div>
                    <div class="flex justify-between items-center text-[11px] text-gray-500 dark:text-gray-400 mt-2">
                        <span class="truncate">${ad.location}</span>
                        <span>${formatTimeAgo(ad.timestamp)}</span>
                    </div>
                </div>
            </div>`;
    }

    function createSkeletonCardHTML() {
        return `<div class="bg-light-surface dark:bg-dark-surface rounded-lg shadow-md overflow-hidden"><div class="w-full h-32 skeleton"></div><div class="p-2 space-y-2"><div class="flex justify-between items-center"><div class="h-4 w-2/5 rounded skeleton"></div><div class="h-5 w-5 rounded-full skeleton"></div></div><div class="h-3.5 w-full rounded skeleton"></div><div class="flex justify-between items-center"><div class="h-3 w-1/3 rounded skeleton"></div><div class="h-3 w-1/4 rounded skeleton"></div></div></div></div>`;
    }
    function showSkeletons() {
        const featuredGrid = document.getElementById('featured-ads-grid'); 
        const freshGrid = document.getElementById('fresh-recommendations-grid');
        const popularGrid = document.getElementById('most-popular-grid');
        let skeletonHTML = createSkeletonCardHTML().repeat(4);
        featuredGrid.innerHTML = skeletonHTML; 
        freshGrid.innerHTML = skeletonHTML;
        popularGrid.innerHTML = skeletonHTML;
    }
    
    function createRelatedProductCardHTML(ad) {
        const action = `viewProductDetail('${ad.id}')`;
        const priceText = parseInt(ad.price) > 0 ? `Rs ${parseInt(ad.price).toLocaleString()}` : 'Free';
        return `
        <div class="flex-shrink-0 w-40 bg-light-surface dark:bg-dark-surface rounded-lg shadow-md overflow-hidden" onclick="${action}">
            <img src="${ad.mainImage}" alt="${ad.title}" class="w-full h-24 object-cover">
            <div class="p-2">
                <p class="font-bold text-sm text-accent">${priceText}</p>
                <h3 class="font-semibold text-xs truncate mt-1">${ad.title}</h3>
            </div>
        </div>`;
    }
    
    async function fetchAllAds() {
        const adsRef = ref(db, 'ads');
        onValue(query(adsRef, orderByChild('timestamp')), (snapshot) => {
            allAdsData = [];
            if (snapshot.exists()) {
                snapshot.forEach(childSnapshot => {
                    const ad = childSnapshot.val();
                    if (ad.status === 'active') {
                        allAdsData.push({ id: childSnapshot.key, ...ad });
                    }
                });
                allAdsData.reverse(); 
            }
            renderFilteredAds();
        });
    }

    function renderFilteredAds() {
        const searchTerm = document.getElementById('home-search-input').value.trim().toLowerCase();
        const searchResultsContainer = document.getElementById('search-results-container');
        const defaultHomeContent = document.getElementById('default-home-content');
        
        if (searchTerm) {
            searchResultsContainer.classList.remove('hidden'); defaultHomeContent.classList.add('hidden');
            const results = allAdsData.filter(ad => ad.title.toLowerCase().includes(searchTerm));
            const resultsGrid = document.getElementById('search-results-grid');
            const noResultsMsg = document.getElementById('search-no-results');
            resultsGrid.innerHTML = '';
            if (results.length > 0) {
                resultsGrid.innerHTML = results.map(ad => createProductCardHTML(ad)).join('');
                noResultsMsg.classList.add('hidden');
            } else { noResultsMsg.classList.remove('hidden'); }
        } else {
            searchResultsContainer.classList.add('hidden'); defaultHomeContent.classList.remove('hidden');
            const featuredGrid = document.getElementById('featured-ads-grid'); 
            const freshGrid = document.getElementById('fresh-recommendations-grid');
            const popularGrid = document.getElementById('most-popular-grid');
            const noAdsMessage = document.getElementById('no-ads-found-message'); 
            const adsContainer = document.getElementById('ads-container');

            let filteredAds = [...allAdsData];
            if (currentFilters.category !== 'All') filteredAds = filteredAds.filter(ad => ad.category === currentFilters.category);
            if (currentFilters.location !== 'All Pakistan') filteredAds = filteredAds.filter(ad => ad.location === currentFilters.location);
            if (currentFilters.brand !== 'All Brands') filteredAds = filteredAds.filter(ad => ad.brand && ad.brand.toLowerCase().includes(currentFilters.brand.toLowerCase()));
            
            if (currentFilters.minPrice) {
                filteredAds = filteredAds.filter(ad => parseInt(ad.price) >= parseInt(currentFilters.minPrice));
            }
            if (currentFilters.maxPrice) {
                filteredAds = filteredAds.filter(ad => parseInt(ad.price) <= parseInt(currentFilters.maxPrice));
            }

            if (filteredAds.length > 0) {
                noAdsMessage.classList.add('hidden'); adsContainer.classList.remove('hidden');
                
                const featuredAds = filteredAds.filter(ad => ad.isFeatured);
                const regularAds = filteredAds.filter(ad => !ad.isFeatured);
                const popularAds = [...filteredAds].sort((a, b) => {
                    const likesA = a.likedBy ? Object.keys(a.likedBy).length : 0;
                    const likesB = b.likedBy ? Object.keys(b.likedBy).length : 0;
                    return likesB - likesA;
                });

                featuredGrid.innerHTML = featuredAds.length > 0 ? featuredAds.slice(0, 8).map(ad => createProductCardHTML(ad)).join('') : '<p class="text-sm text-gray-500 col-span-2">No featured ads in this filter.</p>';
                freshGrid.innerHTML = regularAds.length > 0 ? regularAds.slice(0, 8).map(ad => createProductCardHTML(ad)).join('') : '<p class="text-sm text-gray-500 col-span-2">No fresh recommendations.</p>';
                popularGrid.innerHTML = popularAds.length > 0 ? popularAds.slice(0, 8).map(ad => createProductCardHTML(ad)).join('') : '<p class="text-sm text-gray-500 col-span-2">No popular ads yet.</p>';

            } else {
                noAdsMessage.classList.remove('hidden'); adsContainer.classList.add('hidden');
                featuredGrid.innerHTML = ''; freshGrid.innerHTML = ''; popularGrid.innerHTML = '';
            }
        }
    }
    
    window.applyAllFilters = () => {
        currentFilters.minPrice = document.getElementById('min-price').value || null;
        currentFilters.maxPrice = document.getElementById('max-price').value || null;
        renderFilteredAds();
        closeModal('advanced-filters-modal');
    };

    window.clearAllFilters = () => {
        document.getElementById('min-price').value = '';
        document.getElementById('max-price').value = '';
        currentFilters.minPrice = null;
        currentFilters.maxPrice = null;
        renderFilteredAds();
        closeModal('advanced-filters-modal');
    };

    window.applyCategoryFilter = (category, element) => {
        currentFilters.category = category;
        document.querySelectorAll('.category-item').forEach(item => item.classList.remove('active'));
        element.classList.add('active'); renderFilteredAds();
    };
    window.performSearch = (event) => { renderFilteredAds(); };

    window.renderFeaturedAdsList = () => {
        const grid = document.getElementById('featured-list-grid'); const emptyState = document.getElementById('featured-list-empty-state');
        const searchTerm = document.getElementById('featured-list-search-input').value.trim().toLowerCase();
        let featuredAds = allAdsData.filter(ad => ad.isFeatured);
        if (searchTerm) {
            featuredAds = featuredAds.filter(ad => ad.title.toLowerCase().includes(searchTerm));
        }
        if (featuredAds.length > 0) {
            grid.innerHTML = featuredAds.map(ad => createProductCardHTML(ad)).join('');
            grid.classList.remove('hidden'); emptyState.classList.add('hidden');
        } else {
            grid.innerHTML = ''; grid.classList.add('hidden'); emptyState.classList.remove('hidden');
        }
    };
    window.renderFreshAdsList = () => {
        const grid = document.getElementById('fresh-list-grid'); const emptyState = document.getElementById('fresh-list-empty-state');
        const searchTerm = document.getElementById('fresh-list-search-input').value.trim().toLowerCase();
        let freshAds = allAdsData.filter(ad => !ad.isFeatured);
            if (searchTerm) {
            freshAds = freshAds.filter(ad => ad.title.toLowerCase().includes(searchTerm));
        }
        if (freshAds.length > 0) {
            grid.innerHTML = freshAds.map(ad => createProductCardHTML(ad)).join('');
            grid.classList.remove('hidden'); emptyState.classList.add('hidden');
        } else {
            grid.innerHTML = ''; grid.classList.add('hidden'); emptyState.classList.remove('hidden');
        }
    };
    window.renderMostPopularAdsList = () => {
        const grid = document.getElementById('most-popular-list-grid'); const emptyState = document.getElementById('most-popular-list-empty-state');
        const searchTerm = document.getElementById('most-popular-list-search-input').value.trim().toLowerCase();
        let popularAds = [...allAdsData].sort((a, b) => {
            const likesA = a.likedBy ? Object.keys(a.likedBy).length : 0;
            const likesB = b.likedBy ? Object.keys(b.likedBy).length : 0;
            return likesB - likesA;
        });
            if (searchTerm) {
            popularAds = popularAds.filter(ad => ad.title.toLowerCase().includes(searchTerm));
        }
        if (popularAds.length > 0) {
            grid.innerHTML = popularAds.map(ad => createProductCardHTML(ad)).join('');
            grid.classList.remove('hidden'); emptyState.classList.add('hidden');
        } else {
            grid.innerHTML = ''; grid.classList.add('hidden'); emptyState.classList.remove('hidden');
        }
    };
    
    // --- My Ads, Favorites, Product Detail, Like, Edit, Boost Logic ---
    window.switchMyAdsTab = (tabName) => {
        ['active', 'inactive', 'boosted'].forEach(tab => {
            document.getElementById(`my-ads-${tab}-tab`).classList.remove('active');
            document.getElementById(`my-ads-${tab}-content`).classList.add('hidden');
        });
        
        document.getElementById(`my-ads-${tabName}-tab`).classList.add('active');
        document.getElementById(`my-ads-${tabName}-content`).classList.remove('hidden');

        const emptyState = document.getElementById('my-ads-empty-state');
        const emptyStateTitle = document.getElementById('my-ads-empty-state-title');
        const contentContainer = document.getElementById(`my-ads-${tabName}-content`);

        if (contentContainer.children.length === 0) {
            emptyStateTitle.textContent = `You have no ${tabName} ads.`;
            emptyState.classList.remove('hidden');
        } else {
            emptyState.classList.add('hidden');
        }
    };

    function createMyAdListItemHTML(ad){
        let actionButton = '';
        let statusText = '';
        let statusColor = 'text-gray-500 dark:text-gray-400';

        if (ad.status === 'inactive') {
            const hasCredits = currentUserProfile && (currentUserProfile.adCredits > 0 || currentUserProfile.adCredits === -1);
            const buttonClass = hasCredits 
                ? 'bg-green-500 hover:bg-green-600 text-white' 
                : 'bg-gray-300 dark:bg-gray-600 text-gray-500 cursor-not-allowed';
            const titleText = hasCredits ? '' : 'No ad credits available';
            actionButton = `<button onclick="activateAd(event, '${ad.id}')" class="text-xs font-bold px-3 py-1.5 rounded-md transition-colors flex items-center justify-center space-x-1.5 ${buttonClass}" title="${titleText}"><i class="bi bi-check-circle-fill"></i><span>Activate</span></button>`;
            statusText = 'Inactive';
            statusColor = 'text-orange-500 font-semibold';
        } else if (ad.isFeatured) {
            actionButton = `<button onclick="unboostAd(event, '${ad.id}')" class="bg-gray-500 text-white text-xs font-bold px-3 py-1.5 rounded-md hover:bg-gray-600 transition-colors flex items-center justify-center space-x-1.5"><i class="bi bi-arrow-down-circle-fill"></i><span>Unboost</span></button>`;
            statusText = 'Featured';
            statusColor = 'text-yellow-500 font-semibold';
        } else if (ad.status === 'active') {
            actionButton = `<button onclick="openBoostModal(event, '${ad.id}')" class="bg-yellow-400 text-black text-xs font-bold px-3 py-1.5 rounded-md hover:bg-yellow-500 transition-colors flex items-center justify-center space-x-1.5"><i class="bi bi-rocket-takeoff-fill"></i><span>Boost</span></button>`;
            statusText = 'Active';
            statusColor = 'text-green-500 font-semibold';
        } else if (ad.status === 'blocked') {
            statusText = 'Blocked by Admin';
            statusColor = 'text-red-500 font-semibold';
        }

        const boostTimerHTML = ad.isFeatured ? `<div id="countdown-${ad.id}" class="text-xs text-blue-500 font-medium mt-1"></div>` : '';
        const priceText = parseInt(ad.price) > 0 ? `Rs ${parseInt(ad.price).toLocaleString()}` : 'Free';

        return `<div class="bg-light-surface dark:bg-dark-surface rounded-lg shadow-md p-3 flex items-center space-x-3"><img src="${ad.mainImage}" alt="${ad.title}" class="w-20 h-20 object-cover rounded-md flex-shrink-0"><div class="flex-grow overflow-hidden"><p class="font-semibold truncate">${ad.title}</p><p class="text-accent font-bold text-sm mt-1">${priceText}</p><p class="text-xs ${statusColor} mt-1">${statusText}</p>${boostTimerHTML}</div><div class="flex flex-col space-y-2 items-center flex-shrink-0"><button onclick="editAd('${ad.id}')" class="bg-gray-200 dark:bg-gray-600 text-xs font-bold px-3 py-1.5 rounded-md hover:bg-gray-300 dark:hover:bg-gray-500 transition-colors w-full text-center">Edit</button>${actionButton}</div></div>`;
    }

    function updateAllCountdownTimers(boostedAds) {
        Object.values(boostIntervals).forEach(clearInterval);
        boostedAds.forEach(ad => {
            if (ad.boostExpiry) {
                const countdownElement = document.getElementById(`countdown-${ad.id}`);
                if (countdownElement) {
                    const updateTimer = () => {
                        const now = Date.now();
                        const remaining = ad.boostExpiry - now;
                        if (remaining <= 0) {
                            countdownElement.textContent = "Expired";
                            clearInterval(boostIntervals[ad.id]);
                        } else {
                            const days = Math.floor(remaining / (1000 * 60 * 60 * 24));
                            const hours = Math.floor((remaining % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
                            const minutes = Math.floor((remaining % (1000 * 60 * 60)) / (1000 * 60));
                            const seconds = Math.floor((remaining % (1000 * 60)) / 1000);
                            countdownElement.textContent = `Expires in: ${days}d ${hours}h ${minutes}m ${seconds}s`;
                        }
                    };
                    updateTimer();
                    boostIntervals[ad.id] = setInterval(updateTimer, 1000);
                }
            }
        });
    }

    async function checkAndHandleExpiredBoosts(userAds) {
        const now = Date.now();
        const expiredAds = userAds.filter(ad => ad.isFeatured && ad.boostExpiry && ad.boostExpiry < now);
        for (const ad of expiredAds) {
            await update(ref(db, `ads/${ad.id}`), { isFeatured: false, boostExpiry: null });
            await logTransaction('boost_expired', `Boost expired for: "${ad.title}"`, `0 Credits`);
            showToast(`Boost for "${ad.title}" has expired.`, 'success');
        }
    }

    function renderMyAds(){
        if(!currentUser)return;
        const activeContent = document.getElementById('my-ads-active-content');
        const inactiveContent = document.getElementById('my-ads-inactive-content');
        const boostedContent = document.getElementById('my-ads-boosted-content');
        const alertContainer = document.getElementById('my-ads-activation-alert');
        const userAdsQuery = query(ref(db, 'ads'), orderByChild('uid'), equalTo(currentUser.uid));
        
        onValue(userAdsQuery, async (snapshot) => {
            activeContent.innerHTML = ''; inactiveContent.innerHTML = ''; boostedContent.innerHTML = '';
            alertContainer.innerHTML = ''; alertContainer.classList.add('hidden');
            let allUserAds = [];
            if (snapshot.exists()) {
                snapshot.forEach(childSnapshot => { allUserAds.push({id: childSnapshot.key, ...childSnapshot.val()}); });
            }
            
            await checkAndHandleExpiredBoosts(allUserAds);
            
            const activeAds = allUserAds.filter(ad => ad.status === 'active' && !ad.isFeatured).reverse();
            const inactiveAds = allUserAds.filter(ad => ad.status === 'inactive').reverse();
            const boostedAds = allUserAds.filter(ad => ad.isFeatured).reverse();

            if (activeAds.length > 0) activeContent.innerHTML = activeAds.map(ad => createMyAdListItemHTML(ad)).join('');
            if (inactiveAds.length > 0) inactiveContent.innerHTML = inactiveAds.map(ad => createMyAdListItemHTML(ad)).join('');
            if (boostedAds.length > 0) boostedContent.innerHTML = boostedAds.map(ad => createMyAdListItemHTML(ad)).join('');
            
            if (inactiveAds.length > 0 && currentUserProfile && (currentUserProfile.adCredits > 0 || currentUserProfile.adCredits === -1)) {
                alertContainer.innerHTML = `<div class="bg-blue-100 dark:bg-blue-900 border-l-4 border-blue-500 text-blue-700 dark:text-blue-200 p-4 rounded-lg mb-4 flex justify-between items-center"><div><p class="font-bold">Activate Your Ads!</p><p class="text-sm">You have available credits to make your inactive ads live.</p></div><button onclick="document.getElementById('my-ads-activation-alert').style.display='none'"><i class="bi bi-x-lg"></i></button></div>`;
                alertContainer.classList.remove('hidden');
            }

            updateAllCountdownTimers(boostedAds);

            const currentActiveTab = document.querySelector('.my-ads-tab.active')?.id.split('-')[2];
            switchMyAdsTab(currentActiveTab || 'active');
        });
    }

    window.activateAd = async (event, adId) => {
        event.stopPropagation();
        if (!currentUserProfile) return;
        
        const userSnapshot = await get(ref(db, `users/${currentUser.uid}`));
        const latestUserProfile = userSnapshot.val();

        const hasCredits = latestUserProfile.adCredits > 0 || latestUserProfile.adCredits === -1;
        if (!hasCredits) {
            showToast("You need ad credits to activate this ad.", "error");
            return;
        }

        if (confirm("This will use 1 ad credit. Do you want to activate this ad?")) {
            try {
                await update(ref(db, `ads/${adId}`), { status: 'active' });
                if (latestUserProfile.adCredits !== -1) {
                    await update(ref(db, `users/${currentUser.uid}`), { adCredits: increment(-1) });
                }
                const adSnap = await get(ref(db, `ads/${adId}`));
                await logTransaction('ad_activate', `Activated ad: "${adSnap.val().title}"`, `-1 Ad Credit`);
                showToast("Ad activated successfully!", "success");
            } catch (error) {
                showToast("Failed to activate ad: " + error.message, "error");
            }
        }
    };

    async function renderFavorites() { 
        if(!currentUser) return; 
        const grid = document.getElementById('favorites-grid'); 
        const emptyState = document.getElementById('favorites-empty-state');
        const userSnap = await get(ref(db, `users/${currentUser.uid}`));
        const userProfile = userSnap.val();
        const favoriteIds = userProfile.favorites ? Object.keys(userProfile.favorites) : [];
        
        if(favoriteIds.length > 0) { 
            const favoriteAdsPromises = favoriteIds.map(adId => get(child(ref(db, 'ads'), adId)));
            const favoriteAdsSnaps = await Promise.all(favoriteAdsPromises);
            const favoriteAds = favoriteAdsSnaps.map(snap => ({id: snap.key, ...snap.val()})).filter(ad => ad.status === 'active');
            
            grid.innerHTML = favoriteAds.map(ad => createProductCardHTML(ad)).join('');
            grid.classList.remove('hidden'); 
            emptyState.classList.add('hidden'); 
        } else { 
            grid.innerHTML = ''; 
            grid.classList.add('hidden'); 
            emptyState.classList.remove('hidden'); 
        } 
    }
    
    window.viewProductDetail = adId => { 
        let viewedAds = JSON.parse(localStorage.getItem('viewedAds')) || []; 
        if (!viewedAds.includes(adId)) { 
            update(ref(db, `ads/${adId}`), { visitors: increment(1) }); 
            viewedAds.push(adId); 
            localStorage.setItem('viewedAds', JSON.stringify(viewedAds)); 
        } 
        get(child(ref(db), `ads/${adId}`)).then(snapshot => { 
            if (snapshot.exists()) { 
                currentViewingAd = { id: snapshot.key, ...snapshot.val() }; 
                populateProductDetail(currentViewingAd); 
                navigateTo('product-detail-screen');
            } else { 
                showToast("Ad details not found.", "error"); 
            } 
        }); 
    };
    
    function linkify(text) {
        if (!text) return '';
        const urlRegex = /(\b(https?|ftp|file):\/\/[-A-Z0-9+&@#\/%?=~_|!:,.;]*[-A-Z0-9+&@#\/%=~_|])|(\bwww\.[-A-Z0-9+&@#\/%?=~_|!:,.;]*[-A-Z0-9+&@#\/%=~_|])/ig;
        return text.replace(urlRegex, function(url) {
            let fullUrl = url;
            if (!fullUrl.startsWith('http')) {
                fullUrl = 'http://' + fullUrl;
            }
            return `<a href="${fullUrl}" target="_blank" rel="noopener noreferrer" class="text-blue-500 hover:underline">${url}</a>`;
        });
    }

    async function populateProductDetail(ad){
        populateProductImageSlider(ad.images);
        document.getElementById('product-detail-price').textContent = parseInt(ad.price) > 0 ? `Rs ${parseInt(ad.price).toLocaleString()}` : 'Free';
        document.getElementById('product-detail-title').textContent=ad.title;
        document.getElementById('product-detail-location').textContent=ad.location;
        document.getElementById('product-detail-time').textContent=formatTimeAgo(ad.timestamp);
        document.getElementById('product-detail-visitors').textContent = `${ad.visitors || 0} Views`; 
        const detailsContainer=document.getElementById('product-details-table');
        detailsContainer.innerHTML=`
            ${ad.brand ? `<div class="flex justify-between p-3 border-b border-light-border dark:border-dark-border"><span class="text-gray-600 dark:text-gray-400">Brand</span><span class="font-semibold">${ad.brand}</span></div>` : ''}
            ${ad.condition ? `<div class="flex justify-between p-3 ${ad.category ? 'border-b border-light-border dark:border-dark-border' : ''}"><span class="text-gray-600 dark:text-gray-400">Condition</span><span class="font-semibold">${ad.condition}</span></div>` : ''}
            ${ad.category ? `<div class="flex justify-between p-3"><span class="text-gray-600 dark:text-gray-400">Category</span><span class="font-semibold">${ad.category}</span></div>` : ''}
        `;
        
        document.getElementById('detail-like-count').textContent = ad.likedBy ? Object.keys(ad.likedBy).length : 0;
        document.getElementById('detail-favorite-count').textContent = ad.favoritesCount || 0;

        if(currentUser){
            const isLiked = ad.likedBy?.[currentUser.uid];
            const likeIcon = document.getElementById('detail-like-icon');
            likeIcon.className = isLiked ? 'bi bi-heart-fill text-red-500' : 'bi bi-heart';
            
            const favSnap = await get(ref(db, `users/${currentUser.uid}/favorites/${ad.id}`));
            const isFavorited = favSnap.exists();
            const favIcon = document.getElementById('detail-favorite-icon');
            favIcon.className = isFavorited ? 'bi bi-star-fill text-yellow-500' : 'bi bi-star';
        } else {
            document.getElementById('detail-like-icon').className = 'bi bi-heart';
            document.getElementById('detail-favorite-icon').className = 'bi bi-star';
        }


        renderEventBannerOnProductPage();
        document.getElementById('product-detail-description').innerHTML = linkify(ad.description);

        renderRelatedAds(ad.id);

        const sellerPaymentContainer = document.getElementById('seller-payment-info');
        sellerPaymentContainer.classList.add('hidden');
        const sellerSnap=await get(ref(db,`users/${ad.uid}`));
        if(sellerSnap.exists()){
            const seller=sellerSnap.val();
            document.getElementById('seller-info-name').textContent= seller.storeName || seller.username;
            document.getElementById('seller-info-avatar').src=seller.avatar;
            document.getElementById('seller-member-since').textContent=new Date(seller.memberSince).getFullYear();
            const sellerInfoNameDiv = document.getElementById('seller-info-name').parentElement;
            
            sellerInfoNameDiv.querySelector('.verified-badge')?.remove();
            let badgeHTML = '';
            if (seller.isMonetized) {
                badgeHTML = `<span class="verified-badge text-yellow-400"><i class="bi bi-patch-check-fill"></i></span>`;
            } else if (seller.isVerified) {
                badgeHTML = `<span class="verified-badge text-blue-500"><i class="bi bi-patch-check-fill"></i></span>`;
            }
            if (badgeHTML) sellerInfoNameDiv.innerHTML += badgeHTML;

            const adsQuery=query(ref(db,'ads'),orderByChild('uid'),equalTo(ad.uid)),adsSnap=await get(adsQuery);
            let adCount = 0; if(adsSnap.exists()) { Object.values(adsSnap.val()).forEach(ad => { if (ad.status === 'active') adCount++; }); }
            document.getElementById('seller-active-ads').textContent=adCount; 
            setupWhatsAppButton(seller);
            updateFollowButton(ad.uid);
            
            if(ad.showPaymentDetails && seller.paymentInfo) {
                const paymentDetailsHTML = `
                ${seller.paymentInfo.easypaisa?.number ? `<div class="border-b border-light-border dark:border-dark-border pb-3"><h4 class="font-semibold text-green-500 mb-2">Easypaisa</h4><div class="flex justify-between text-sm"><span class="text-gray-500">Title:</span><span>${seller.paymentInfo.easypaisa.name}</span></div><div class="flex justify-between text-sm"><span class="text-gray-500">Number:</span><div class="flex items-center space-x-2"><span id="p-detail-ep">${seller.paymentInfo.easypaisa.number}</span><i class="bi bi-clipboard cursor-pointer text-accent" onclick="copyToClipboard('p-detail-ep')"></i></div></div></div>` : ''}
                ${seller.paymentInfo.jazzcash?.number ? `<div class="pt-3"><h4 class="font-semibold text-red-500 mb-2">Jazzcash</h4><div class="flex justify-between text-sm"><span class="text-gray-500">Title:</span><span>${seller.paymentInfo.jazzcash.name}</span></div><div class="flex justify-between text-sm"><span class="text-gray-500">Number:</span><div class="flex items-center space-x-2"><span id="p-detail-jc">${seller.paymentInfo.jazzcash.number}</span><i class="bi bi-clipboard cursor-pointer text-accent" onclick="copyToClipboard('p-detail-jc')"></i></div></div></div>` : ''}`;
                if(paymentDetailsHTML.trim()) {
                    document.getElementById('seller-payment-details-container').innerHTML = paymentDetailsHTML;
                    sellerPaymentContainer.classList.remove('hidden');
                }
            }
        } else { setupWhatsAppButton(null); } 
    }
    
    function renderRelatedAds(currentAdId) {
        const container = document.getElementById('related-ads-container');
        const relatedAds = allAdsData.filter(ad => ad.isFeatured && ad.id !== currentAdId).slice(0, 6);
        if (relatedAds.length > 0) {
            container.innerHTML = relatedAds.map(ad => createRelatedProductCardHTML(ad)).join('');
            document.getElementById('related-ads-section').style.display = 'block';
        } else {
            container.innerHTML = '';
            document.getElementById('related-ads-section').style.display = 'none';
        }
    }
    
    window.handleDetailLikeClick = (event) => {
        if (currentViewingAd && currentViewingAd.id) {
            toggleAdLike(event, currentViewingAd.id);
        } else {
            console.error("currentViewingAd is not set. Cannot like.");
        }
    };

    window.handleDetailFavoriteClick = (event) => {
        if (currentViewingAd && currentViewingAd.id) {
            toggleAdFavorite(event, currentViewingAd.id);
        } else {
            console.error("currentViewingAd is not set. Cannot favorite.");
        }
    };

    window.toggleAdLike = async (event, adId) => {
        event.stopPropagation();
        if (!currentUser) { return navigateTo('auth-screen'); }

        const adRef = ref(db, `ads/${adId}`);
        const adSnap = await get(adRef);
        if (!adSnap.exists()) return;

        const adData = adSnap.val();
        
        if (currentUser.uid === adData.uid) {
            return showToast("You cannot like your own ad.", "error");
        }

        const sellerUid = adData.uid;
        const isCurrentlyLiked = adData.likedBy?.[currentUser.uid];
        
        const updateVisualState = (isLiked) => {
            const gridIcon = document.getElementById(`like-icon-${adId}`);
            const detailIcon = document.getElementById('detail-like-icon');
            const elements = [gridIcon, detailIcon].filter(Boolean); 
            
            elements.forEach(el => {
                el.className = isLiked ? 'bi bi-heart-fill text-red-500' : 'bi bi-heart';
            });
        };
        
        updateVisualState(!isCurrentlyLiked);
        
        try {
            await runTransaction(ref(db, `users/${sellerUid}/totalLikes`), (currentLikes) => (currentLikes || 0) + (isCurrentlyLiked ? -1 : 1));
            await runTransaction(ref(db, `ads/${adId}/likedBy/${currentUser.uid}`), (isLiked) => (isLiked ? null : true));
            
            // Update count on detail page if visible
            const likeCountEl = document.getElementById('detail-like-count');
            if(likeCountEl && historyStack[historyStack.length - 1] === 'product-detail-screen') {
                const currentCount = parseInt(likeCountEl.textContent);
                likeCountEl.textContent = isCurrentlyLiked ? currentCount - 1 : currentCount + 1;
            }
        } catch (error) {
            console.error("Like toggle failed:", error);
            showToast("An error occurred.", "error");
            updateVisualState(isCurrentlyLiked);
        }
    };
    
    window.toggleAdFavorite = async (event, adId) => {
        event.stopPropagation();
        if (!currentUser) { return navigateTo('auth-screen'); }
        
        const favRef = ref(db, `users/${currentUser.uid}/favorites/${adId}`);
        const isCurrentlyFavorited = (await get(favRef)).exists();
        
        const updateVisualState = (isFavorited) => {
            const detailIcon = document.getElementById('detail-favorite-icon');
            if(detailIcon){
                detailIcon.className = isFavorited ? 'bi bi-star-fill text-yellow-500' : 'bi bi-star';
            }
        };
        
        updateVisualState(!isCurrentlyFavorited);
        
        try {
            await set(favRef, isCurrentlyFavorited ? null : true);
            
            const adFavoritesCountRef = ref(db, `ads/${adId}/favoritesCount`);
            await runTransaction(adFavoritesCountRef, (currentCount) => {
                if (isCurrentlyFavorited) {
                    return (currentCount || 1) - 1; 
                } else {
                    return (currentCount || 0) + 1; 
                }
            });

            const favCountEl = document.getElementById('detail-favorite-count');
            if(favCountEl && historyStack[historyStack.length - 1] === 'product-detail-screen') {
                const currentCount = parseInt(favCountEl.textContent);
                favCountEl.textContent = isCurrentlyFavorited ? currentCount - 1 : currentCount + 1;
            }

            showToast(isCurrentlyFavorited ? 'Removed from favorites.' : 'Added to favorites!', 'success');
        } catch (error) {
            console.error("Favorite toggle failed:", error);
            showToast("An error occurred.", "error");
            updateVisualState(isCurrentlyFavorited);
        }
    };


    window.editAd=adId=>{get(child(ref(db),`ads/${adId}`)).then(snapshot=>{if(snapshot.exists()){currentEditingAd={id:snapshot.key,...snapshot.val()};document.getElementById('edit-title').value=currentEditingAd.title;document.getElementById('edit-description').value=currentEditingAd.description||'';document.getElementById('edit-category').value=currentEditingAd.category;document.getElementById('edit-location-text').textContent=currentEditingAd.location;
    const priceText = parseInt(currentEditingAd.price) > 0 ? `Rs ${parseInt(currentEditingAd.price).toLocaleString()}` : 'Free';
    document.getElementById('edit-price-display').textContent = priceText;
    const imageContainer=document.getElementById('edit-image-preview-container');imageContainer.innerHTML=currentEditingAd.images.map(url=>`<img src="${url}" class="w-full h-24 object-cover rounded-lg">`).join('');navigateTo('edit-ad-screen')}else{showToast("Could not find ad to edit.", "error")}})};window.saveAdChanges=async()=>{if(!currentEditingAd)return;const updatedData={title:document.getElementById('edit-title').value.trim(),description:document.getElementById('edit-description').value.trim(),category:document.getElementById('edit-category').value,location:document.getElementById('edit-location-text').textContent.trim()};if(!updatedData.title||!updatedData.location)return showToast("Title and Location are required.", "error");try{await update(ref(db,`ads/${currentEditingAd.id}`),updatedData);showToast("Ad updated!", "success");navigateTo('my-ads-screen')}catch(error){showToast("Update failed: "+error.message, "error")}};
    window.deleteAd=async()=>{if(!currentEditingAd)return;const adTitle = currentEditingAd.title; if(confirm("Are you sure you want to delete this ad?")){try{await remove(ref(db,`ads/${currentEditingAd.id}`));await logTransaction('ad_delete', `Deleted ad: "${adTitle}"`, `Ad slot freed`);showToast("Ad deleted.", "success");navigateTo('my-ads-screen')}catch(error){showToast("Failed to delete ad: "+error.message, "error")}}};
    
    window.openBoostModal = (event, adId) => {
        event.stopPropagation();
            if (!currentUserProfile) { return navigateTo('auth-screen'); }
        get(ref(db, `users/${currentUser.uid}`)).then((snapshot) => {
            if(snapshot.exists()) {
                currentBoostingAdId = adId;
                document.getElementById('boost-credits-count').textContent = snapshot.val().boostCredits || 0;
                openModal('boost-options-modal');
            }
        });
    };

    window.confirmBoost = async (duration, cost) => {
        if (!currentBoostingAdId || !currentUserProfile) return;
        const userSnapshot = await get(ref(db, `users/${currentUser.uid}`));
        const latestUserProfile = userSnapshot.val();

        if (latestUserProfile.boostCredits < cost) {
            showToast("Not enough boost credits. Please buy a package.", "error");
            closeModal('boost-options-modal');
            return navigateTo('plans-screen');
        }
        try {
            const boostExpiry = Date.now() + (duration * 24 * 60 * 60 * 1000);
            await update(ref(db, `ads/${currentBoostingAdId}`), { isFeatured: true, boostExpiry: boostExpiry });
            await update(ref(db, `users/${currentUser.uid}`), { boostCredits: increment(-cost) });
            await logTransaction('ad_boost', `Boosted ad for ${duration} days`, `-${cost} Boost Credits`);
            showToast(`Ad boosted for ${duration} days!`, "success");
            closeModal('boost-options-modal');
            currentBoostingAdId = null;
        } catch (error) {
            showToast("Failed to boost ad: " + error.message, "error");
        }
    };
    
    window.unboostAd = async (event, adId) => { event.stopPropagation(); if (confirm("Are you sure you want to unboost this ad? Your credits will not be refunded.")) { try { await update(ref(db, `ads/${adId}`), { isFeatured: false, boostExpiry: null }); showToast("Ad unboosted.", "success"); } catch (error) { showToast("Failed to unboost ad: " + error.message, "error"); } } };

    // --- WHATSAPP ORDER ---
    function setupWhatsAppButton(seller) { const btn = document.getElementById('whatsapp-order-btn'); if (seller && seller.phone && seller.whatsAppUnlocked) { btn.disabled = false; } else { btn.disabled = true; } }
    window.orderOnWhatsApp = async () => { if (!currentViewingAd) return; const sellerSnap = await get(ref(db, `users/${currentViewingAd.uid}`)); if (!sellerSnap.exists()) { showToast("Seller not found.", "error"); return; } const seller = sellerSnap.val(); if (!seller.phone || !seller.whatsAppUnlocked) { showToast("Seller does not accept WhatsApp orders.", "error"); return; } const title = currentViewingAd.title; const price = parseInt(currentViewingAd.price) > 0 ? `Rs ${parseInt(currentViewingAd.price).toLocaleString()}` : 'Free'; const message = `Hi, I'm interested in your ad on Reoffy Pakistan:\n\n*${title}*\nPrice: *${price}*\n\nIs this still available?`; const whatsappUrl = `https://wa.me/${seller.phone}?text=${encodeURIComponent(message)}`; window.open(whatsappUrl, '_blank'); };

    // --- P2P ORDER MODAL SYSTEM ---
    window.openOrderModal = async () => {
        if (!currentUser) return navigateTo('auth-screen');
        if (!currentViewingAd) return;
        if (currentUser.uid === currentViewingAd.uid) return showToast("You cannot order your own item.", "error");

        document.getElementById('order-modal-img').src = currentViewingAd.mainImage;
        document.getElementById('order-modal-title').textContent = currentViewingAd.title;
        document.getElementById('order-modal-price').textContent = parseInt(currentViewingAd.price) > 0 ? `Rs ${parseInt(currentViewingAd.price).toLocaleString()}` : 'Free';
        
        const sellerPaymentDiv = document.getElementById('order-seller-payment-info');
        sellerPaymentDiv.innerHTML = '<div class="mini-loader"></div>';
        
        openModal('order-modal');

        try {
            let sellerSnap = await get(ref(db, `users/${currentViewingAd.uid}/paymentInfo`));
            if(!sellerSnap.exists()) {
                const userRoot = await get(ref(db, `users/${currentViewingAd.uid}`));
                if(userRoot.exists() && userRoot.val().paymentInfo) {
                    sellerSnap = { exists: () => true, val: () => userRoot.val().paymentInfo };
                }
            }

            if(sellerSnap.exists()) {
                    const info = sellerSnap.val();
                    let html = '';
                    if(info.easypaisa && info.easypaisa.number) html += `<p class="font-semibold text-green-600">Easypaisa: ${info.easypaisa.number} (${info.easypaisa.name})</p>`;
                    if(info.jazzcash && info.jazzcash.number) html += `<p class="font-semibold text-red-600">Jazzcash: ${info.jazzcash.number} (${info.jazzcash.name})</p>`;
                    
                    sellerPaymentDiv.innerHTML = html || '<p class="text-red-500 font-bold">Payment Method Not Available. Contact Seller.</p>';
            } else {
                    sellerPaymentDiv.innerHTML = '<p class="text-red-500 font-bold">Payment Method Not Available. Contact Seller.</p>';
            }
        } catch(e) {
            sellerPaymentDiv.innerHTML = '<p class="text-red-500">Error fetching info</p>';
        }
    };
    
    window.updateOrderScreenshotName = () => { const i=document.getElementById('order-screenshot-input'),l=document.getElementById('order-screenshot-label');if(i.files&&i.files.length>0){orderScreenshotFile=i.files[0];l.textContent=orderScreenshotFile.name}else{orderScreenshotFile=null;l.textContent='Upload Screenshot'} };

    window.submitOrder = async () => {
        const address = document.getElementById('order-address').value.trim();
        const senderName = document.getElementById('order-sender-name').value.trim();
        const senderAcc = document.getElementById('order-account-number').value.trim();
        const tid = document.getElementById('order-tid').value.trim();
        
        if(!address || !senderName || !senderAcc || !tid || !orderScreenshotFile) return showToast("Please fill all fields and upload proof.", "error");
        
        const btn = document.getElementById('submit-order-btn');
        btn.disabled = true; btn.innerHTML = '<div class="mini-loader mx-auto"></div>';
        
        try {
            const { url } = await uploadImageToImgBB(orderScreenshotFile);
            const orderData = {
                buyerId: currentUser.uid,
                sellerId: currentViewingAd.uid,
                adId: currentViewingAd.id,
                adTitle: currentViewingAd.title,
                adImage: currentViewingAd.mainImage,
                price: currentViewingAd.price,
                deliveryAddress: address,
                paymentProof: {
                    senderName, senderAccount: senderAcc, tid, screenshot: url
                },
                status: 'Pending',
                timestamp: Date.now()
            };
            
            const newOrderRef = await push(ref(db, 'orders'), orderData);
            
            // Notification to Seller
            const notification = {
                recipient: currentViewingAd.uid,
                title: "New Order Received!",
                body: `You have a new order for ${currentViewingAd.title}. Check My Orders.`,
                timestamp: Date.now(),
                type: "order_received",
                orderId: newOrderRef.key
            };
            await push(ref(db, 'mailbox'), notification);
            
            // Set notification flag for seller
            await update(ref(db, `users/${currentViewingAd.uid}/notifications`), { unreadOrders: true });

            showToast("Order placed successfully!", "success");
            closeModal('order-modal');
            // Reset fields
            document.getElementById('order-address').value = '';
            document.getElementById('order-sender-name').value = '';
            document.getElementById('order-account-number').value = '';
            document.getElementById('order-tid').value = '';
            document.getElementById('order-screenshot-input').value = '';
            document.getElementById('order-screenshot-label').textContent = 'Upload Screenshot';
            orderScreenshotFile = null;
        } catch(e) {
            showToast("Order failed: " + e.message, "error");
        } finally {
            btn.disabled = false; btn.textContent = 'Submit Order';
        }
    };

    // --- PAYMENT SCREEN (UPDATED for GIFT CODE) ---
    async function renderPaymentScreen() {
        const snap = await get(ref(db, 'config/paymentMethods'));
        if (snap.exists()) {
            const methods = snap.val();
            if (methods.easypaisa) {
                document.getElementById('easypaisa-icon').src = methods.easypaisa.iconUrl || '';
                document.getElementById('easypaisa-title').textContent = methods.easypaisa.accountTitle || '';
                document.getElementById('easypaisa-acc').textContent = methods.easypaisa.accountNumber || '';
            }
            if (methods.jazzcash) {
                document.getElementById('jazzcash-icon').src = methods.jazzcash.iconUrl || '';
                document.getElementById('jazzcash-title').textContent = methods.jazzcash.accountTitle || '';
                document.getElementById('jazzcash-acc').textContent = methods.jazzcash.accountNumber || '';
            }
        }
        selectPaymentMethod('easypaisa'); // Default
    }

    window.selectPaymentMethod = (method) => {
        currentPaymentMethod = method;
        const tabs = ['easypaisa', 'jazzcash', 'giftcode'];
        tabs.forEach(t => {
            const el = document.getElementById(`${t}-tab`);
            if(t === method) el.classList.add('active'); else el.classList.remove('active');
        });
        
        const manualSection = document.getElementById('manual-payment-section');
        const giftSection = document.getElementById('giftcode-section');
        const submitBtn = document.getElementById('submit-payment-btn');

        if (method === 'giftcode') {
            manualSection.classList.add('hidden');
            giftSection.classList.remove('hidden');
            submitBtn.textContent = 'Redeem Gift Code';
            submitBtn.onclick = submitGiftCode;
        } else {
            manualSection.classList.remove('hidden');
            giftSection.classList.add('hidden');
            submitBtn.textContent = 'Submit for Review';
            submitBtn.onclick = submitForReview;
            
            const epDetails = document.getElementById('payment-details-easypaisa');
            const jcDetails = document.getElementById('payment-details-jazzcash');
            if(method === 'easypaisa') { epDetails.classList.remove('hidden'); jcDetails.classList.add('hidden'); }
            else { epDetails.classList.add('hidden'); jcDetails.classList.remove('hidden'); }
        }
    };

    window.submitGiftCode = async () => {
        const code = document.getElementById('gift-code-input').value.trim();
        if(!code) return showToast("Please enter a code.", "error");
        if(!currentUser) return showToast("Please log in.", "error");

        const btn = document.getElementById('submit-payment-btn');
        btn.disabled = true; btn.innerHTML = '<div class="mini-loader mx-auto"></div>';
        
        try {
            const codeRef = ref(db, `config/giftCodes/${code}`);
            const snap = await get(codeRef);
            if(!snap.exists()) throw new Error("Invalid Gift Code.");
            
            const giftData = snap.val();
            if(giftData.usesLeft <= 0) throw new Error("This code has been fully redeemed.");
            
            // Activate Plan based on planId in gift code config
            const planRef = ref(db, `config/plans/${giftData.planId}`);
            const planSnap = await get(planRef);
            if(!planSnap.exists()) throw new Error("Associated plan not found.");
            const plan = planSnap.val();
            
            const updates = {};
            updates[`config/giftCodes/${code}/usesLeft`] = increment(-1);
            if (plan.adCredits === -1) updates[`users/${currentUser.uid}/adCredits`] = -1;
            else updates[`users/${currentUser.uid}/adCredits`] = increment(plan.adCredits);
            
            updates[`users/${currentUser.uid}/boostCredits`] = increment(plan.boostCredits);
            if (plan.grantsVerifiedBadge) updates[`users/${currentUser.uid}/isVerified`] = true;
            if (plan.unlocksWhatsAppButton) updates[`users/${currentUser.uid}/whatsAppUnlocked`] = true;
            
            await update(ref(db), updates);
            await logTransaction('plan_purchase', `Redeemed Gift Code: ${code}`, `Activated ${plan.name}`);
            
            showToast("Plan activated successfully!", "success");
            navigateTo('home-screen');
        } catch(e) {
            showToast(e.message, "error");
        } finally {
            btn.disabled = false; btn.textContent = 'Redeem Gift Code';
        }
    };

    window.copyToClipboard = (elementId) => {
        const textToCopy = document.getElementById(elementId).textContent;
        navigator.clipboard.writeText(textToCopy).then(() => {
            showToast('Copied to clipboard!', 'success');
        }).catch(err => {
            showToast('Failed to copy.', 'error');
            console.error('Copy failed', err);
        });
    };

    // --- PACKAGE PURCHASE FLOW ---
    async function renderPlans() {
        const plansContainer = document.getElementById('plans-container');
        plansContainer.innerHTML = '<div class="screen-loader"><div class="loader"></div></div>';
        const plansRef = ref(db, 'config/plans');
        const snapshot = await get(plansRef);
        if (snapshot.exists()) {
            plansContainer.innerHTML = '';
            snapshot.forEach(child => {
                const planId = child.key; const plan = child.val();
                let durationText = '/ Lifetime';
                if (plan.duration > 0) {
                    if (plan.duration % 30 === 0) { const months = plan.duration / 30; durationText = `/ ${months} Month${months > 1 ? 's' : ''}`; } 
                    else { durationText = `/ ${plan.duration} days`; }
                }

                const priceHTML = plan.originalPrice && plan.originalPrice > plan.price
                    ? `<p class="text-4xl font-extrabold my-4"><span class="text-2xl font-normal text-gray-500 line-through mr-2">Rs ${plan.originalPrice}</span>Rs ${plan.price}<span class="text-base font-normal text-gray-500 dark:text-gray-400">${durationText}</span></p>`
                    : `<p class="text-4xl font-extrabold my-4">Rs ${plan.price}<span class="text-base font-normal text-gray-500 dark:text-gray-400">${durationText}</span></p>`;

                let featuresHTML = `<li class="flex items-center"><i class="bi bi-check-circle-fill text-accent mr-3"></i> ${plan.adCredits === -1 ? 'Unlimited' : plan.adCredits} Ad Listings</li><li class="flex items-center"><i class="bi bi-check-circle-fill text-accent mr-3"></i> ${plan.boostCredits} Featured Ads (Boosts)</li>`;
                if (plan.grantsVerifiedBadge) featuresHTML += `<li class="flex items-center"><i class="bi bi-patch-check-fill text-accent mr-3"></i> Permanent Verified Badge</li>`;
                if (plan.unlocksWhatsAppButton) featuresHTML += `<li class="flex items-center"><i class="bi bi-whatsapp text-accent mr-3"></i> Unlock WhatsApp Orders</li>`;

                if (plan.features && Array.isArray(plan.features)) {
                    plan.features.forEach(feature => {
                        featuresHTML += `<li class="flex items-center"><i class="bi bi-star-fill text-accent mr-3"></i> ${feature}</li>`;
                    });
                }

                plansContainer.innerHTML += `<div class="bg-light-surface dark:bg-dark-surface border-2 border-accent p-6 rounded-lg text-center shadow-lg shadow-accent/20"><h3 class="text-2xl font-bold text-accent">${plan.name}</h3>${priceHTML}<ul class="space-y-3 text-left text-gray-700 dark:text-gray-300 my-6">${featuresHTML}</ul><button class="w-full bg-accent hover:bg-accent-dark text-white font-bold py-3 rounded-lg text-lg transition-colors" onclick="navigateTo('payment-screen', false, { planId: '${planId}', planName: '${plan.name}', price: ${plan.price} })">Choose ${plan.name}</button></div>`;
            });
        } else { plansContainer.innerHTML = '<p class="text-center text-gray-500">No subscription plans available.</p>'; }
    }
    window.updateScreenshotName = () => { const i=document.getElementById('screenshot-input'),l=document.getElementById('screenshot-label');if(i.files&&i.files.length>0){screenshotFile=i.files[0];l.textContent=screenshotFile.name}else{screenshotFile=null;l.textContent='Upload Screenshot'} };
    window.submitForReview=async()=>{const t=document.getElementById('transaction-id-input').value.trim();if(!t||!screenshotFile)return showToast("Provide TID and screenshot.", "error");if(!currentUser)return showToast("Please log in.", "error");const b=document.getElementById('submit-payment-btn');b.disabled=true;b.innerHTML=`<div class="mini-loader mx-auto"></div>`;try{const{url:s}=await uploadImageToImgBB(screenshotFile),p={userId:currentUser.uid,username:currentUserProfile.username,tid:t,screenshotUrl:s,planId:currentPurchaseDetails.planId,planName:currentPurchaseDetails.planName,price:currentPurchaseDetails.price,status:'pending',timestamp:Date.now()};await push(ref(db,'payment-requests'),p);
    await logTransaction('plan_purchase_request', `Requested '${currentPurchaseDetails.planName}' plan`, `Rs ${currentPurchaseDetails.price}`);
    navigateTo('pending-approval-screen')}catch(e){showToast("Submission failed: "+e.message, "error")}finally{b.disabled=false;b.textContent='Submit for Review';document.getElementById('transaction-id-input').value='';screenshotFile=null;document.getElementById('screenshot-input').value='';document.getElementById('screenshot-label').textContent='Upload Screenshot'}};
    
    // --- MY ORDERS SYSTEM ---
    window.switchMyOrdersTab = (tab) => {
        document.getElementById('my-orders-buying-tab').classList.toggle('active', tab === 'buying');
        document.getElementById('my-orders-selling-tab').classList.toggle('active', tab === 'selling');
        document.getElementById('my-orders-history-tab').classList.toggle('active', tab === 'history');
        
        document.getElementById('my-orders-buying-content').classList.toggle('hidden', tab !== 'buying');
        document.getElementById('my-orders-selling-content').classList.toggle('hidden', tab !== 'selling');
        document.getElementById('my-orders-history-content').classList.toggle('hidden', tab !== 'history');
        
        const contentIds = { 'buying': 'my-orders-buying-content', 'selling': 'my-orders-selling-content', 'history': 'my-orders-history-content' };
        const visibleContent = document.getElementById(contentIds[tab]);
        const emptyState = document.getElementById('my-orders-empty-state');
        
        if(visibleContent.children.length === 0) emptyState.classList.remove('hidden'); else emptyState.classList.add('hidden');
    };

    function renderMyOrders() {
        if(!currentUser) return;
        const buyingContent = document.getElementById('my-orders-buying-content');
        const sellingContent = document.getElementById('my-orders-selling-content');
        const historyContent = document.getElementById('my-orders-history-content');
        const emptyState = document.getElementById('my-orders-empty-state');
        
        buyingContent.innerHTML = ''; sellingContent.innerHTML = ''; historyContent.innerHTML = '';
        
        const allOrdersRef = query(ref(db, 'orders'), orderByChild('timestamp'));
        
        onValue(allOrdersRef, (snap) => {
            buyingContent.innerHTML = ''; sellingContent.innerHTML = ''; historyContent.innerHTML = '';
            if(snap.exists()) {
                    snap.forEach(c => {
                        const o = {id: c.key, ...c.val()};
                        const isHistory = o.status === 'Completed' || o.status === 'Cancelled';
                        
                        if (o.buyerId === currentUser.uid) {
                            if (isHistory) historyContent.innerHTML += createOrderCardHTML(o, 'buying');
                            else buyingContent.innerHTML += createOrderCardHTML(o, 'buying');
                        }
                        if (o.sellerId === currentUser.uid) {
                            if (isHistory) historyContent.innerHTML += createOrderCardHTML(o, 'selling');
                            else sellingContent.innerHTML += createOrderCardHTML(o, 'selling');
                        }
                    });
            }
            
            // Determine current active tab to check empty state
            const activeTab = document.querySelector('.my-orders-tab.active').id.split('-')[2];
            switchMyOrdersTab(activeTab);
        });
    }

    function createOrderCardHTML(order, type) {
        const isSeller = type === 'selling';
        const statusColor = { 'Pending': 'text-yellow-500', 'Approved': 'text-blue-500', 'Shipped': 'text-purple-500', 'Completed': 'text-green-500', 'Cancelled': 'text-red-500' }[order.status] || 'text-gray-500';
        
        let actionHTML = '';
        if(isSeller && order.status !== 'Completed' && order.status !== 'Cancelled') {
            actionHTML = `
            <div class="mt-3 border-t border-light-border dark:border-dark-border pt-2">
                <label class="text-xs font-bold">Update Status:</label>
                <select onchange="updateOrderStatus('${order.id}', this.value)" class="w-full mt-1 bg-gray-100 dark:bg-gray-700 border rounded p-2 text-sm">
                    <option ${order.status === 'Pending' ? 'selected' : ''}>Pending</option>
                    <option ${order.status === 'Approved' ? 'selected' : ''}>Approved</option>
                    <option ${order.status === 'Shipped' ? 'selected' : ''}>Shipped</option>
                    <option ${order.status === 'Completed' ? 'selected' : ''}>Completed</option>
                    <option ${order.status === 'Cancelled' ? 'selected' : ''}>Cancelled</option>
                </select>
            </div>`;
        }

        // New Badge for Seller
        let newBadgeHTML = '';
        if (isSeller && order.status === 'Pending') {
            newBadgeHTML = `<span class="bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded ml-2">NEW</span>`;
        }
        
        // Review Button for Buyer in History if Completed
        let reviewBtnHTML = '';
        if (!isSeller && order.status === 'Completed') {
            if (!order.isReviewed) {
                reviewBtnHTML = `<button onclick="openReviewModal('${order.id}', '${order.sellerId}')" class="w-full mt-2 text-xs bg-yellow-500 text-white py-2 rounded font-bold hover:bg-yellow-600 transition-colors"><i class="bi bi-star-fill mr-1"></i>Rate Trustworthiness</button>`;
            } else {
                    reviewBtnHTML = `<div class="w-full mt-2 text-xs text-center text-gray-500 font-semibold"><i class="bi bi-check-circle-fill mr-1 text-green-500"></i>Reviewed</div>`;
            }
        }

        return `
        <div class="bg-light-surface dark:bg-dark-surface p-4 rounded-lg shadow-md relative">
            <div class="flex space-x-3">
                <img src="${order.adImage}" class="w-16 h-16 rounded object-cover">
                <div class="flex-grow">
                    <div class="flex items-center">
                        <h3 class="font-bold text-sm truncate max-w-[150px]">${order.adTitle}</h3>
                        ${newBadgeHTML}
                    </div>
                    <p class="text-accent font-bold">Rs ${parseInt(order.price).toLocaleString()}</p>
                    <p class="text-xs font-semibold ${statusColor} mt-1">${order.status}</p>
                    <p class="text-[10px] text-gray-400 mt-1">${new Date(order.timestamp).toLocaleDateString()}</p>
                </div>
            </div>
            <button onclick="viewOrderDetail('${order.id}')" class="w-full mt-3 text-xs bg-gray-200 dark:bg-gray-700 py-2 rounded font-bold hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors">View Details</button>
            ${reviewBtnHTML}
            ${actionHTML}
        </div>`;
    }

    window.updateOrderStatus = async (orderId, newStatus) => {
        const message = prompt(`Optional: Enter a message for the buyer regarding ${newStatus} status:`, "");
        
        try {
            const orderSnap = await get(ref(db, `orders/${orderId}`));
            if (!orderSnap.exists()) return;
            const order = orderSnap.val();

            const updates = { status: newStatus };
            if(message) {
                updates.latestSellerMessage = message;
                updates.lastUpdated = Date.now();
            }

            await update(ref(db, `orders/${orderId}`), updates);
            
            const notificationTitle = `Order ${newStatus}`;
            const notificationBody = message ? `Seller says: "${message}"` : `Your order status has been updated to ${newStatus}.`;
            
            const notification = {
                recipient: order.buyerId,
                title: notificationTitle,
                body: notificationBody,
                timestamp: Date.now(),
                type: "order_update",
                orderId: orderId
            };
            await push(ref(db, 'mailbox'), notification);

            if (newStatus === 'Completed') {
                await update(ref(db, `users/${order.sellerId}`), { totalOrdersCompleted: increment(1) });
            }
            showToast(`Status updated to ${newStatus}`, 'success');
        } catch(e) {
            showToast("Failed to update status", "error");
        }
    };
    
    async function checkOrderNotifications() {
        if(!currentUser) return;
        const notifRef = ref(db, `users/${currentUser.uid}/notifications/unreadOrders`);
        onValue(notifRef, (snap) => {
            const isUnread = snap.val();
            const orderDot = document.querySelector('#account-screen .bi-box-seam + p + span'); 
            if(orderDot) {
                if(isUnread) {
                    orderDot.outerHTML = `<span class="bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full ml-auto">NEW</span>`;
                    sendLocalNotification("Reoffy Pakistan", "You have new order updates!");
                } else {
                        if(orderDot.textContent === 'NEW') orderDot.outerHTML = `<i class="bi bi-chevron-right ml-auto"></i>`;
                }
            }
        });
    }

    window.viewOrderDetail = async (orderId) => {
        const contentDiv = document.getElementById('order-detail-content');
        contentDiv.innerHTML = '<div class="screen-loader"><div class="loader"></div></div>';
        navigateTo('order-detail-screen');
        
        const snap = await get(ref(db, `orders/${orderId}`));
        if(!snap.exists()) {
            contentDiv.innerHTML = '<p class="text-center">Order not found.</p>';
            return;
        }
        const order = snap.val();
        const isSeller = currentUser.uid === order.sellerId;
        
        // Stepper Logic
        const steps = ['Pending', 'Approved', 'Shipped', 'Completed'];
        let currentStepIndex = steps.indexOf(order.status);
        if (currentStepIndex === -1 && order.status === 'Cancelled') currentStepIndex = -1;

        let stepperHTML = `<div class="stepper-wrapper">`;
        steps.forEach((step, index) => {
            let statusClass = '';
            if (order.status === 'Cancelled') {
                statusClass = 'cancelled';
            } else {
                    if (index <= currentStepIndex) statusClass = 'completed';
                    if (index === currentStepIndex) statusClass = 'active';
            }
            if(order.status === 'Cancelled' && index === 0) statusClass = 'cancelled';

            stepperHTML += `
                <div class="stepper-item ${statusClass}">
                    <div class="step-counter">${index + 1}</div>
                    <div class="step-name">${step}</div>
                </div>
            `;
        });
        stepperHTML += `</div>`;
        
        if(order.status === 'Cancelled') {
                stepperHTML = `<div class="bg-red-100 dark:bg-red-900 text-red-600 dark:text-red-200 p-3 rounded-lg text-center font-bold mb-4">Order Cancelled</div>`;
        }

        // Seller Message Block
        let messageHTML = '';
        if(order.latestSellerMessage) {
            messageHTML = `
            <div class="bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800 p-3 rounded-lg mb-4">
                <p class="text-xs text-blue-600 dark:text-blue-300 font-bold mb-1">Seller Message:</p>
                <p class="text-sm text-gray-800 dark:text-gray-200 italic">"${order.latestSellerMessage}"</p>
            </div>`;
        }

        // Payment Proof - Hidden by default
        let paymentProofHTML = `
            <div class="bg-light-surface dark:bg-dark-surface p-4 rounded-lg shadow border border-light-border dark:border-dark-border">
                <h3 class="font-bold mb-2">Payment Proof</h3>
                <p class="text-sm"><span class="text-gray-500">Sender:</span> ${order.paymentProof.senderName}</p>
                <p class="text-sm"><span class="text-gray-500">Account:</span> ${order.paymentProof.senderAccount}</p>
                <p class="text-sm"><span class="text-gray-500">TID:</span> ${order.paymentProof.tid}</p>
                <button onclick="document.getElementById('proof-img-container-${order.id}').classList.toggle('hidden')" class="text-sm text-accent font-bold mt-2 hover:underline">View Payment Screenshot</button>
                <div id="proof-img-container-${order.id}" class="mt-3 relative group cursor-pointer hidden" onclick="openScreenshotPreview('${order.paymentProof.screenshot}')">
                    <img src="${order.paymentProof.screenshot}" class="w-full h-40 object-cover rounded-lg border border-light-border dark:border-dark-border">
                    <div class="absolute inset-0 bg-black/30 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity rounded-lg">
                        <span class="text-white text-sm font-bold"><i class="bi bi-eye-fill mr-1"></i>View Full</span>
                    </div>
                </div>
            </div>`;

        contentDiv.innerHTML = `
            <div class="space-y-4">
                <div class="bg-light-surface dark:bg-dark-surface p-4 rounded-lg shadow flex items-center space-x-4">
                    <img src="${order.adImage}" class="w-20 h-20 rounded-lg object-cover">
                    <div>
                        <h2 class="font-bold text-lg leading-tight">${order.adTitle}</h2>
                        <p class="text-accent font-bold text-xl mt-1">Rs ${parseInt(order.price).toLocaleString()}</p>
                    </div>
                </div>
                
                <div class="bg-light-surface dark:bg-dark-surface p-4 rounded-lg shadow border border-light-border dark:border-dark-border">
                    <h3 class="font-bold mb-4">Order Status</h3>
                    ${stepperHTML}
                    ${messageHTML}
                </div>
                
                <div class="bg-light-surface dark:bg-dark-surface p-4 rounded-lg shadow border border-light-border dark:border-dark-border">
                    <h3 class="font-bold mb-2">Delivery Details</h3>
                    <p class="text-gray-700 dark:text-gray-300 whitespace-pre-wrap text-sm">${order.deliveryAddress}</p>
                </div>

                ${paymentProofHTML}
                
                <div class="pt-4 pb-8">
                        ${!isSeller ? `<button onclick="startChat()" class="w-full bg-accent text-white font-bold py-3 rounded-lg mb-2 shadow-lg shadow-accent/30">Chat with Seller</button>` : ''}
                        ${isSeller ? `<button onclick="startChat()" class="w-full bg-accent text-white font-bold py-3 rounded-lg mb-2 shadow-lg shadow-accent/30">Chat with Buyer</button>` : ''}
                </div>
            </div>
        `;
        
            get(ref(db, `ads/${order.adId}`)).then(snap => {
                if(snap.exists()) {
                    currentViewingAd = {id: snap.key, ...snap.val()};
                } else {
                    currentViewingAd = { 
                        id: order.adId, 
                        uid: isSeller ? order.buyerId : order.sellerId, 
                        title: order.adTitle,
                        mainImage: order.adImage
                    };
                }
            });
            
            if(isSeller) {
                window.startChat = async () => {
                    const chatKey = [currentUser.uid, order.buyerId].sort().join('_') + '_' + order.adId;
                    const chatSnap = await get(ref(db, `chats/${chatKey}`));
                    if(chatSnap.exists()) {
                    openExistingChat(chatKey, order.buyerId);
                    } else {
                        const t=Date.now(),d={adId:order.adId,adTitle:order.adTitle,adImage:order.adImage,participants:{[currentUser.uid]:true,[order.buyerId]:true},lastMessage:"",timestamp:t};
                        await set(ref(db,`chats/${chatKey}`),d); await set(ref(db,`user-chats/${currentUser.uid}/${chatKey}`),t); await set(ref(db,`user-chats/${order.buyerId}/${chatKey}`),t);
                        openExistingChat(chatKey, order.buyerId);
                    }
                }
            }
    };

// --- REVIEW SYSTEM (UPDATED) ---
    window.openReviewModal = (orderId, sellerId) => {
        currentReviewOrder = { orderId, sellerId };
        document.getElementById('review-text').value = '';
        document.getElementById('review-type').selectedIndex = 0;
        // clear stars
        document.querySelectorAll('input[name="rating"]').forEach(el => el.checked = false);
        openModal('rate-review-modal');
    };

    window.submitReview = async () => {
        if (!currentReviewOrder) return;
        const ratingEl = document.querySelector('input[name="rating"]:checked');
        const rating = ratingEl ? parseInt(ratingEl.value) : 0;
        const type = document.getElementById('review-type').value;
        const text = document.getElementById('review-text').value.trim();

        if (rating === 0) return showToast("Please select a rating.", "error");

        const btn = document.getElementById('submit-review-btn');
        btn.disabled = true; btn.innerHTML = '<div class="mini-loader mx-auto"></div>';

        // Map Star Rating to Trust Score Points
        let trustPoints = 0;
        if(rating === 1) trustPoints = 0.5;
        else if(rating === 2) trustPoints = 1.0;
        else if(rating === 3) trustPoints = 2.0;
        else if(rating === 4) trustPoints = 3.5;
        else if(rating === 5) trustPoints = 5.0;

        try {
            const reviewData = {
                rating, type, text, reviewerId: currentUser.uid, reviewerName: currentUserProfile.username, 
                trustPointsAwarded: trustPoints,
                timestamp: Date.now()
            };
            
            // Save Review
            await push(ref(db, `reviews/${currentReviewOrder.sellerId}`), reviewData);
            
            // Update Order Status
            await update(ref(db, `orders/${currentReviewOrder.orderId}`), { isReviewed: true });
            
            // Update Seller Trust Score & Ratings
            const sellerRef = ref(db, `users/${currentReviewOrder.sellerId}`);
            await runTransaction(sellerRef, (seller) => {
                if (seller) {
                    seller.ratingSum = (seller.ratingSum || 0) + rating;
                    seller.ratingCount = (seller.ratingCount || 0) + 1;
                    seller.trustScore = (seller.trustScore || 0) + trustPoints;
                }
                return seller;
            });
            
            // Scam Report Logic
            if (type === 'scam') {
                await push(ref(db, 'admin/reports'), { 
                    type: 'scam_report', 
                    reportedUser: currentReviewOrder.sellerId, 
                    reporter: currentUser.uid, 
                    details: text,
                    timestamp: Date.now()
                });
                showToast("Review submitted. Admin notified of scam report.", "success");
            } else {
                showToast(`Review submitted! Seller got +${trustPoints} Trust Points.`, "success");
            }

            closeModal('rate-review-modal');
            renderMyOrders(); // refresh UI
        } catch(e) {
            showToast("Failed to submit review: " + e.message, "error");
        } finally {
            btn.disabled = false; btn.textContent = 'Submit Review';
        }
    };


    // --- PUBLIC PROFILE & CHAT (MODIFIED) ---
    window.viewPublicProfile = async uid => {
        if (!uid) return;
        const profileScreen = document.getElementById('public-profile-screen');
        profileScreen.innerHTML = '<div class="screen-loader"><div class="loader"></div></div>'; 
        navigateTo('public-profile-screen');

        const userSnap = await get(ref(db, `users/${uid}`));
        if (!userSnap.exists()) {
            profileScreen.innerHTML = '<p class="text-center p-8">Seller profile not found.</p>';
            return showToast("Seller profile not found.", "error");
        }
        const profileData = userSnap.val();
        const isOwner = currentUser && currentUser.uid === uid;

        const followersCount = profileData.followers ? Object.keys(profileData.followers).length : 0;
        const completedOrders = profileData.totalOrdersCompleted || 0;
        
        // Trust Score Logic
        const trustScore = profileData.trustScore ? profileData.trustScore.toFixed(1) : "0.0";
        
        let statsAndCreditsHTML = `
        <div class="bg-light-surface dark:bg-dark-surface p-4 rounded-lg shadow space-y-4">
            <div class="flex justify-around text-center">
                <div>
                    <p class="text-xl font-extrabold text-blue-500">${followersCount}</p>
                    <p class="text-[10px] text-gray-600 dark:text-gray-400 uppercase font-bold">Followers</p>
                </div>
                <div>
                    <p class="text-xl font-extrabold text-green-500">${completedOrders}</p>
                    <p class="text-[10px] text-gray-600 dark:text-gray-400 uppercase font-bold">Orders</p>
                </div>
                <div>
                    <p class="text-xl font-extrabold text-accent">${trustScore}</p>
                    <p class="text-[10px] text-gray-600 dark:text-gray-400 uppercase font-bold">Trust Score</p>
                </div>
            </div>
            <div class="border-t border-light-border dark:border-dark-border pt-3 flex flex-col items-center">
                <div class="flex items-center space-x-2">
                    <i class="bi bi-shield-check text-2xl text-accent"></i>
                    <span class="text-lg font-bold">Trust Level</span>
                </div>
                <p class="text-xs text-gray-500">Higher score means more reliable.</p>
            </div>
        </div>`;
        
        if (isOwner) {
            statsAndCreditsHTML += `
            <div class="bg-light-surface dark:bg-dark-surface p-4 rounded-lg shadow mt-4">
                <h3 class="font-bold text-lg mb-2">My Credits</h3>
                <div class="flex justify-around text-center">
                    <div>
                        <p class="text-2xl font-extrabold text-accent">${profileData.adCredits === -1 ? 'Unlimited' : profileData.adCredits ?? 0}</p>
                        <p class="text-xs text-gray-600 dark:text-gray-400">Ad Credits</p>
                    </div>
                    <div>
                        <p class="text-2xl font-extrabold text-yellow-500">${profileData.boostCredits ?? 0}</p>
                        <p class="text-xs text-gray-600 dark:text-gray-400">Boost Credits</p>
                    </div>
                </div>
            </div>`;
        }
        
        const whatsAppStatusHTML = profileData.whatsAppUnlocked ? `<div class="flex items-center text-sm mt-2 text-green-600 dark:text-green-400 font-semibold"><i class="bi bi-whatsapp mr-2"></i>Accepts WhatsApp Orders</div>` : '';

        const adsSnap = await get(query(ref(db, 'ads'), orderByChild('uid'), equalTo(uid)));
        let adsHTML = ''; let emptyStateDisplay = 'hidden'; let adsGridDisplay = '';
        if (adsSnap.exists()) {
            let activeAds = [];
            Object.entries(adsSnap.val()).forEach(([key, ad]) => { 
                if (ad.status === 'active') {
                    activeAds.push({ ...ad, id: key });
                }
            });
            activeAds.reverse();
            if (activeAds.length > 0) { adsHTML = activeAds.map(ad => createProductCardHTML(ad)).join(''); } else { emptyStateDisplay = 'flex'; adsGridDisplay = 'hidden'; }
        } else { emptyStateDisplay = 'flex'; adsGridDisplay = 'hidden'; }

        const displayName = profileData.storeName || profileData.username;
        const usernameDisplay = profileData.storeName ? `<p class="text-sm text-gray-500 dark:text-gray-400">@${profileData.username}</p>` : '';
        
        let badgeHTML = '';
        if (profileData.isMonetized) {
            badgeHTML = `<span class="inline-flex items-center bg-yellow-100 dark:bg-yellow-900 text-yellow-700 dark:text-yellow-300 text-sm font-semibold px-2.5 py-1 rounded-full ml-3"><i class="bi bi-patch-check-fill mr-1.5"></i>Monetized</span>`;
        } else if (profileData.isVerified) {
            badgeHTML = `<span class="inline-flex items-center bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 text-sm font-semibold px-2.5 py-1 rounded-full ml-3"><i class="bi bi-patch-check-fill mr-1.5"></i>Verified</span>`;
        }

        let storeInfoHTML = '';
        if (profileData.storeName) {
            const categoriesHTML = profileData.storeCategories?.map(cat => `<span class="bg-gray-200 dark:bg-gray-700 text-xs font-semibold px-2.5 py-1 rounded-full">${cat}</span>`).join('') || '';
            const descriptionHTML = profileData.storeDescription ? `<p class="text-sm text-gray-600 dark:text-gray-400 mt-2 whitespace-pre-wrap">${profileData.storeDescription}</p>` : '';
            storeInfoHTML = `
            <div class="bg-light-surface dark:bg-dark-surface p-4 rounded-lg shadow space-y-3">
                ${categoriesHTML ? `<div><h3 class="text-base font-bold">Store Categories</h3><div class="flex flex-wrap gap-2 mt-2">${categoriesHTML}</div></div>` : ''}
                ${descriptionHTML ? (categoriesHTML ? `<hr class="border-light-border dark:border-dark-border">` : '') : ''}
                ${descriptionHTML ? `<div><h3 class="text-base font-bold">About Store</h3>${descriptionHTML}</div>` : ''}
            </div>`;
        }
        
        const fullProfileHTML = `
            <main class="main-content no-scrollbar pb-24">
                <header class="p-4 flex items-center space-x-4 sticky top-0 bg-light-surface/80 dark:bg-dark-bg/80 backdrop-blur-sm z-20 border-b border-light-border dark:border-dark-border">
                    <i class="bi bi-arrow-left text-xl cursor-pointer" onclick="goBack()"></i>
                    <h1 class="text-xl font-bold">Seller Profile</h1>
                </header>
                <div class="p-4 space-y-6">
                    <div class="flex items-center space-x-4">
                        <div class="relative">
                            <img src="${profileData.avatar}" class="w-20 h-20 rounded-full bg-light-surface dark:bg-dark-surface p-1 object-cover border-2 border-accent">
                            ${isOwner ? `<input type="file" id="profile-picture-upload" class="hidden" accept="image/*" onchange="handleProfilePictureChange(event)"><div id="profile-upload-icon" onclick="document.getElementById('profile-picture-upload').click()" class="absolute bottom-0 right-0 bg-accent text-white rounded-full w-7 h-7 flex items-center justify-center cursor-pointer border-2 border-light-surface dark:border-dark-bg"><i class="bi bi-pencil-fill text-sm"></i></div>` : ''}
                        </div>
                        <div>
                            <div class="flex items-center">
                                <h2 class="text-2xl font-bold">${displayName}</h2>
                                ${badgeHTML}
                            </div>
                            ${usernameDisplay}
                            <p class="text-sm text-gray-500 dark:text-gray-400 mt-1">Member since ${new Date(profileData.memberSince).getFullYear()}</p>
                            ${whatsAppStatusHTML}
                        </div>
                    </div>
                    ${statsAndCreditsHTML}
                    ${storeInfoHTML}
                    <div>
                        <h3 class="text-lg font-semibold mb-3">Active Ads</h3>
                        <div class="grid grid-cols-2 gap-3 ${adsGridDisplay}">${adsHTML}</div>
                        <div class="${emptyStateDisplay} flex-col items-center justify-center text-center p-8"><i class="bi bi-file-earmark-post-fill text-6xl text-gray-400 dark:text-gray-600 mb-4"></i><h2 class="text-xl font-bold">No active ads.</h2><p class="text-gray-600 dark:text-gray-400 mt-2">This seller has not listed any products yet.</p></div>
                    </div>
                </div>
            </main>`;
        profileScreen.innerHTML = fullProfileHTML;
    };

    window.handleProfilePictureChange=async e=>{
        const f=e.target.files[0]; if(!f||!currentUser)return;
        const i=document.getElementById('profile-upload-icon'); i.innerHTML=`<div class="mini-loader mx-auto !w-4 !h-4"></div>`;
        try{ const{url:n}=await uploadImageToImgBB(f);
            await updateProfile(auth.currentUser,{photoURL:n}); await update(ref(db,`users/${currentUser.uid}`),{avatar:n});
            document.querySelector('#public-profile-screen img').src = n;
            showToast("Profile picture updated!", "success")
        }catch(err){ console.error("Profile picture upload failed:",err); showToast("Upload failed.", "error")
        }finally{ i.innerHTML=`<i class="bi bi-pencil-fill text-sm"></i>` }
    };

    async function openChatWithDetails(k,a,o){
        currentChatKey=k;
        document.getElementById('chat-detail-name').textContent = o.storeName || o.username; document.getElementById('chat-detail-avatar').src=o.avatar;
        document.getElementById('chat-detail-product').textContent=`Regarding: ${a.title}`;
        const nameContainer = document.getElementById('chat-detail-name').parentElement;
        
        nameContainer.querySelector('.verified-badge')?.remove();
        let badgeHTML = '';
        if (o.isMonetized) {
            badgeHTML = `<span class="verified-badge text-yellow-400"><i class="bi bi-patch-check-fill"></i></span>`;
        } else if (o.isVerified) {
            badgeHTML = `<span class="verified-badge text-blue-500"><i class="bi bi-patch-check-fill"></i></span>`;
        }
        if (badgeHTML) nameContainer.innerHTML += badgeHTML;

        navigateTo('chat-detail-screen');
        await set(ref(db,`user-chats/${currentUser.uid}/${k}`),Date.now());
        const m=document.getElementById('chat-messages-container'),r=ref(db,`messages/${currentChatKey}`);
        chatListener=onValue(query(r,orderByChild('timestamp')),s=>{
            m.innerHTML='';
            if(s.exists()){ s.forEach(c=>{ const g=c.val(),b=document.createElement('div');
                    if(g.type === 'image') {
                        b.innerHTML = `<img src="${g.content}" alt="Chat Image">`;
                        b.classList.add('chat-bubble', 'chat-bubble-image', g.senderId === currentUser.uid ? 'chat-bubble-sent' : 'chat-bubble-received');
                    } else {
                        b.textContent=g.content; 
                        b.classList.add('chat-bubble',g.senderId===currentUser.uid?'chat-bubble-sent':'chat-bubble-received');
                    }
                    m.appendChild(b) }) }
            m.scrollTop=m.scrollHeight
        })
    }
    window.startChat=async()=>{
        if(!currentUser){ nextScreenAfterLogin={screenId: 'product-detail-screen', params: currentViewingAd?.id }; return navigateTo('auth-screen'); }
        if(!currentViewingAd)return showToast("Ad details missing.", "error");
        if(currentUser.uid===currentViewingAd.uid)return showToast("You cannot chat on your own ad.", "error");
        const s=currentViewingAd.uid,a=currentViewingAd.id,k=[currentUser.uid,s].sort().join('_')+'_'+a,u=await get(ref(db,`users/${s}`)),p=u.exists()?u.val():{uid:s,username:"Seller",avatar:`https://i.pravatar.cc/150?u=${s}`};
        const c=await get(ref(db,`chats/${k}`));
        if(!c.exists()){
            const t=Date.now(),d={adId:a,adTitle:currentViewingAd.title,adImage:currentViewingAd.mainImage,participants:{[currentUser.uid]:true,[s]:true},lastMessage:"",timestamp:t};
            await set(ref(db,`chats/${k}`),d); await set(ref(db,`user-chats/${currentUser.uid}/${k}`),t); await set(ref(db,`user-chats/${s}/${k}`),t)
        }
        openChatWithDetails(k,currentViewingAd,p)
    };

    async function sendChatMessage(messageData) {
        if(!currentChatKey || !currentUser) return;
        const timestamp = Date.now();
        const lastMessageText = messageData.type === 'image' ? 'Photo' : messageData.content;
        const finalMessage = { ...messageData, senderId: currentUser.uid, timestamp: timestamp };
        await push(ref(db, `messages/${currentChatKey}`), finalMessage);
        await update(ref(db, `chats/${currentChatKey}`), { lastMessage: lastMessageText, timestamp: timestamp });
    }

    window.sendMessage=async()=>{ const input = document.getElementById('chat-input'), text = input.value.trim(); if (!text) return;
        sendChatMessage({ type: 'text', content: text }); input.value = '';
    };
    window.handleChatImageSelection = async (event) => {
        const file = event.target.files[0]; if (!file) return;
        const sendBtn = document.getElementById('chat-send-btn'); sendBtn.disabled = true;
        sendBtn.innerHTML = '<div class="mini-loader mx-auto"></div>';
        try {
            const { url } = await uploadImageToImgBB(file);
            await sendChatMessage({ type: 'image', content: url });
        } catch(err) {
            showToast('Image could not be sent.', 'error');
        } finally {
            sendBtn.disabled = false; sendBtn.innerHTML = '<i class="bi bi-send-fill text-xl"></i>';
            event.target.value = '';
        }
    };

    window.openExistingChat=async(k,o)=>{ const c=await get(ref(db,`chats/${k}`)); if(!c.exists())return showToast("Chat not found.", "error");
        const d=c.val(),a=await get(ref(db,`ads/${d.adId}`)),ad=a.exists()?a.val():{title:"Deleted Ad"},u=await get(ref(db,`users/${o}`)),ud=u.exists()?u.val():{username:'User',avatar:'https://i.pravatar.cc/150'};
        openChatWithDetails(k,ad,ud)
    };
    async function renderChatList(){
        if(!currentUser)return;
        const c=document.getElementById('chat-list'),e=document.getElementById('chat-empty-state'),r=ref(db,`user-chats/${currentUser.uid}`);
        onValue(r,async s=>{ c.innerHTML='<div class="screen-loader"><div class="loader"></div></div>';
            if(s.exists()){ e.style.display='none';
                const d=s.val(),k=Object.keys(d),p=k.map(key=>get(ref(db,`chats/${key}`)).then(v=>({key,...v.val()}))),m=(await Promise.all(p)).filter(v=>v.participants);
                m.sort((a,b)=>b.timestamp-a.timestamp); const u={};
                m.forEach(chat=>{ const o=Object.keys(chat.participants).find(id=>id!==currentUser.uid); if(o&&!u[o])u[o]=get(ref(db,`users/${o}`)) });
                const n=await Promise.all(Object.values(u)),users={};
                Object.keys(u).forEach((uid,i)=>{ users[uid]=n[i].val()||{username:'User',avatar:`https://i.pravatar.cc/150?u=${uid}`} });
                let h=''; m.forEach(chat=>{ const o=Object.keys(chat.participants).find(id=>id!==currentUser.uid); if(!o)return;
                    const user=users[o],i=chat.timestamp>(d[chat.key]||0);
                    
                    let badgeHTML = '';
                    if (user.isMonetized) {
                        badgeHTML = `<span class="verified-badge text-yellow-400"><i class="bi bi-patch-check-fill"></i></span>`;
                    } else if (user.isVerified) {
                        badgeHTML = `<span class="verified-badge text-blue-500"><i class="bi bi-patch-check-fill"></i></span>`;
                    }

                    h+=`<div class="flex items-center p-4 cursor-pointer hover:bg-gray-100 dark:hover:bg-dark-surface" onclick="openExistingChat('${chat.key}', '${o}')"><img src="${user.avatar}" class="w-14 h-14 rounded-full mr-4 object-cover"><div class="flex-grow overflow-hidden"><div class="flex justify-between items-center"><div class="flex items-center truncate"><p class="font-bold truncate">${user.storeName || user.username}</p>${badgeHTML}</div><div class="flex items-center space-x-2"><p class="text-xs text-gray-500 flex-shrink-0 ml-2">${new Date(chat.timestamp).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</p>${i?'<div class="w-2.5 h-2.5 bg-accent rounded-full"></div>':''}</div></div><p class="text-sm text-gray-600 dark:text-gray-400 truncate">${chat.lastMessage||`About: ${chat.adTitle}`}</p></div></div>`
                }); c.innerHTML=h
            }else{ e.style.display='flex'; c.innerHTML='' }
        })
    }

    // --- TRANSACTION LOGGING & HISTORY ---
    async function logTransaction(type, description, details) {
        if (!currentUser) return;
        const transaction = { type: type, description: description, details: details, timestamp: Date.now() };
        await push(ref(db, `users/${currentUser.uid}/transactions`), transaction);
    }
    
    async function renderTransactionHistory() {
        if(!currentUser) return;
        const list = document.getElementById('transaction-list'); const emptyState = document.getElementById('transaction-empty-state');
        const transRef = query(ref(db, `users/${currentUser.uid}/transactions`), orderByChild('timestamp'));

        onValue(transRef, (snapshot) => {
            list.innerHTML = '';
            if (snapshot.exists()) { let transactions = []; snapshot.forEach(child => transactions.push(child.val())); transactions.reverse();
                transactions.forEach(t => {
                    const iconMap = {
                        'plan_purchase': 'bi-bag-check-fill text-green-500', 'plan_purchase_request': 'bi-credit-card-fill text-purple-500', 'ad_post': 'bi-file-earmark-plus-fill text-blue-500', 'ad_delete': 'bi-file-earmark-minus-fill text-gray-500',
                        'ad_boost': 'bi-rocket-takeoff-fill text-yellow-500', 'boost_expired': 'bi-hourglass-split text-gray-500', 'referral_reward': 'bi-gift-fill text-pink-500', 'ad_pending': 'bi-file-earmark-arrow-down-fill text-orange-500',
                        'ad_activate': 'bi-file-earmark-check-fill text-green-500'
                    };
                    const icon = iconMap[t.type] || 'bi-receipt text-gray-400';
                    list.innerHTML += `<div class="bg-light-surface dark:bg-dark-surface p-3 rounded-lg flex items-center space-x-4"><i class="bi ${icon} text-2xl w-8 text-center"></i><div class="flex-grow"><p class="font-semibold">${t.description}</p><p class="text-xs text-gray-500">${new Date(t.timestamp).toLocaleString()}</p></div><p class="text-sm font-medium text-gray-700 dark:text-gray-300">${t.details}</p></div>`;
                });
                list.classList.remove('hidden'); emptyState.classList.add('hidden');
            } else { list.classList.add('hidden'); emptyState.classList.remove('hidden'); }
        });
    }

        // --- MAILBOX & HELP CENTER ---
    async function openHelpCenter() {
        const container = document.getElementById('help-center-links');
        container.innerHTML = '<p class="text-center text-gray-500">Loading support options...</p>';
        const snap = await get(ref(db, 'config/helpCenter'));
        if (snap.exists()) {
            const data = snap.val(); let html = '';
            if (data.whatsapp) html += `<a href="${data.whatsapp}" target="_blank" class="flex items-center p-3 bg-light-surface dark:bg-dark-surface rounded-lg text-green-500 font-semibold"><i class="bi bi-whatsapp text-2xl mr-4"></i>Contact on WhatsApp</a>`;
            if (data.telegram) html += `<a href="${data.telegram}" target="_blank" class="flex items-center p-3 bg-light-surface dark:bg-dark-surface rounded-lg text-blue-500 font-semibold"><i class="bi bi-telegram text-2xl mr-4"></i>Contact on Telegram</a>`;
            if (data.email) html += `<a href="mailto:${data.email}" class="flex items-center p-3 bg-light-surface dark:bg-dark-surface rounded-lg text-red-500 font-semibold"><i class="bi bi-envelope-at-fill text-2xl mr-4"></i>Contact via Email</a>`;
            if (data.other?.url) html += `<a href="${data.other.url}" target="_blank" class="flex items-center p-3 bg-light-surface dark:bg-dark-surface rounded-lg font-semibold"><i class="bi bi-info-circle-fill text-2xl mr-4"></i>${data.other.title || 'More Info'}</a>`;
            container.innerHTML = html || '<p class="text-center text-gray-500">No support options available right now.</p>';
        } else { container.innerHTML = '<p class="text-center text-gray-500">No support options available right now.</p>'; }
    }
    function updateNotificationDots(show) {
        const accountNavDot = document.getElementById('account-nav-dot'); const mailboxMenuDot = document.getElementById('mailbox-menu-dot');
        if (show) { accountNavDot?.classList.remove('hidden'); mailboxMenuDot?.classList.remove('hidden'); } 
        else { accountNavDot?.classList.add('hidden'); mailboxMenuDot?.classList.add('hidden'); }
    }

    async function checkForNewMail() {
        if (!currentUser) return;
        const mailRef = query(ref(db, 'mailbox'), orderByChild('timestamp'));
        const snapshot = await get(mailRef);
        if (snapshot.exists()) {
            let latestTimestamp = 0;
            snapshot.forEach(child => { 
                const msg = child.val();
                // Check if message is for everyone or specific user
                if ((msg.recipient === 'all' || msg.recipient === currentUser.uid) && msg.timestamp > latestTimestamp) {
                    latestTimestamp = msg.timestamp;
                }
            });
            const lastRead = localStorage.getItem('lastMailTimestamp') || 0;
            if (latestTimestamp > lastRead) updateNotificationDots(true); else updateNotificationDots(false);
        }
    }
    
    window.deleteMailMessage = (event, msgId) => {
        event.stopPropagation();
        if (confirm('Are you sure you want to delete this message?')) {
            let deletedMails = JSON.parse(localStorage.getItem('deletedMailIds')) || [];
            if (!deletedMails.includes(msgId)) {
                deletedMails.push(msgId);
                localStorage.setItem('deletedMailIds', JSON.stringify(deletedMails));
            }
            renderMailbox();
            showToast('Message deleted.', 'success');
        }
    };

    async function renderMailbox() {
        if (!currentUser) return;
        const list = document.getElementById('mailbox-list'); const emptyState = document.getElementById('mailbox-empty-state');
        const mailRef = query(ref(db, 'mailbox'), orderByChild('timestamp'));
            
        onValue(mailRef, (snapshot) => {
            list.innerHTML = '';
            const deletedMails = JSON.parse(localStorage.getItem('deletedMailIds')) || [];
            if (snapshot.exists()) { let messages = [];
                snapshot.forEach(child => { 
                    const msg = { id: child.key, ...child.val() }; 
                    if (!deletedMails.includes(msg.id) && (msg.recipient === 'all' || msg.recipient === currentUser.uid)) {
                        messages.push(msg);
                    }
                });
                messages.reverse();
                if (messages.length > 0) {
                    messages.forEach(msg => { 
                        list.innerHTML += `<div class="relative group p-4 cursor-pointer hover:bg-gray-100 dark:hover:bg-dark-surface" onclick="showMailboxDetail('${msg.id}')">
                            <div class="flex justify-between items-start mb-1">
                                <p class="font-bold pr-10">${msg.title}</p>
                                <p class="text-xs text-gray-500 flex-shrink-0">${formatTimeAgo(msg.timestamp)}</p>
                            </div>
                            <p class="text-sm text-gray-600 dark:text-gray-400 truncate">${msg.body}</p>
                            <button onclick="deleteMailMessage(event, '${msg.id}')" class="absolute top-3 right-3 text-gray-400 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"><i class="bi bi-trash-fill"></i></button>
                        </div>`; 
                    });
                    list.classList.remove('hidden'); emptyState.classList.add('hidden');
                } else { list.classList.add('hidden'); emptyState.classList.remove('hidden'); }
            } else { list.classList.add('hidden'); emptyState.classList.remove('hidden'); }
        });
    }

    window.showMailboxDetail = async (msgId) => {
        const msgSnap = await get(ref(db, `mailbox/${msgId}`)); if (!msgSnap.exists()) return; const msg = msgSnap.val();
        document.getElementById('mailbox-detail-title').textContent = msg.title; document.getElementById('mailbox-detail-body').textContent = msg.body;
        const imgEl = document.getElementById('mailbox-detail-image'); const linkEl = document.getElementById('mailbox-detail-link');
        if (msg.imageUrl) { imgEl.src = msg.imageUrl; imgEl.classList.remove('hidden'); } else { imgEl.classList.add('hidden'); }
        if (msg.linkUrl) { linkEl.href = msg.linkUrl; if(msg.linkText) linkEl.textContent = msg.linkText;
            linkEl.classList.remove('hidden'); linkEl.style.display = 'block';
        } else { linkEl.classList.add('hidden'); }
        openModal('mailbox-detail-modal');
    };
    
    // --- EVENT BANNER LOGIC ---
    async function fetchAndDisplayEventBanner() {
        const bannerContainer = document.getElementById('event-banner-container');
        try {
            const bannerRef = ref(db, 'config/eventBanner');
            const snapshot = await get(bannerRef);
            if (snapshot.exists()) {
                eventBannerData = snapshot.val(); 
                if (eventBannerData.enabled && eventBannerData.imageUrl && eventBannerData.linkUrl) {
                    document.getElementById('event-banner-image').src = eventBannerData.imageUrl;
                    document.getElementById('event-banner-link').href = eventBannerData.linkUrl;
                    document.getElementById('event-banner-close').addEventListener('click', (e) => {
                        e.stopPropagation();
                        bannerContainer.classList.remove('show');
                    });
                    setTimeout(() => { bannerContainer.classList.add('show'); }, 500);
                }
            }
        } catch (error) {
            console.error("Could not fetch event banner:", error);
        }
    }

    function renderEventBannerOnProductPage() {
        const placeholder = document.getElementById('product-detail-event-banner-placeholder');
        if (eventBannerData && eventBannerData.enabled && eventBannerData.imageUrl) {
            const bannerHTML = `<a href="${eventBannerData.linkUrl || '#'}" target="_blank" class="block rounded-lg overflow-hidden"><img src="${eventBannerData.imageUrl}" alt="Special Event" class="w-full h-auto object-contain"></a>`;
            placeholder.innerHTML = bannerHTML;
            placeholder.classList.remove('hidden');
        } else {
            placeholder.innerHTML = '';
            placeholder.classList.add('hidden');
        }
    }
    
    let sliderIntervals = new Map();
    function initSlider(container, interval = 3000) {
        const wrapper = container.querySelector('.slider-wrapper'); const slides = container.querySelectorAll('.slider-slide');
        if (slides.length <= 1) return; let currentIndex = 0; let startX = 0; let currentTranslate = 0; let prevTranslate = 0;
        let isDragging = false; let animationId = 0; function setSliderPosition() { wrapper.style.transform = `translateX(${currentTranslate}px)`; }
        function animation() { setSliderPosition(); if (isDragging) requestAnimationFrame(animation); }
        function touchStart(index) { return function (event) { currentIndex = index; startX = event.touches[0].clientX; isDragging = true;
                animationId = requestAnimationFrame(animation); wrapper.style.transition = 'none'; if (sliderIntervals.has(container)) clearInterval(sliderIntervals.get(container)); }; }
        function touchMove(event) { if (isDragging) { const currentPosition = event.touches[0].clientX; currentTranslate = prevTranslate + currentPosition - startX; } }
        function touchEnd() { isDragging = false; cancelAnimationFrame(animationId); const movedBy = currentTranslate - prevTranslate;
            if (movedBy < -50 && currentIndex < slides.length - 1) currentIndex++; if (movedBy > 50 && currentIndex > 0) currentIndex--;
            setPositionByIndex(); wrapper.style.transition = 'transform 0.3s ease-in-out'; startAutoSwipe(); }
        function setPositionByIndex() { currentTranslate = currentIndex * -container.clientWidth; prevTranslate = currentTranslate;
            setSliderPosition(); if(container.parentElement.id === 'product-image-slider') document.getElementById('image-counter-text').textContent = `${currentIndex + 1}/${slides.length}`; }
        function nextSlide() { currentIndex = (currentIndex + 1) % slides.length; setPositionByIndex(); }
        function startAutoSwipe() { if (sliderIntervals.has(container)) clearInterval(sliderIntervals.get(container));
                const newIntervalId = setInterval(nextSlide, interval); sliderIntervals.set(container, newIntervalId); }
        slides.forEach((slide, index) => { slide.addEventListener('touchstart', touchStart(index)); slide.addEventListener('touchmove', touchMove); slide.addEventListener('touchend', touchEnd); });
        startAutoSwipe();
    }
    
    function populateProductImageSlider(images) {
            const sliderContainer = document.getElementById('product-image-slider');
            if(!images || images.length === 0) { sliderContainer.innerHTML = `<img src="" class="w-full h-72 object-contain" alt="Product Image">`; return; }
            sliderContainer.innerHTML = `<div class="slider-container h-full"><div class="slider-wrapper h-full">${images.map(img => `<div class="slider-slide h-full"><img src="${img}" class="w-full h-full object-contain" alt="Product Image"></div>`).join('')}</div></div><div id="product-detail-image-counter" class="absolute bottom-4 right-4 bg-black/70 text-white text-sm px-3 py-1 rounded-full"><i class="bi bi-camera-fill"></i> <span id="image-counter-text">1/${images.length}</span></div>`;
            if (images.length > 1) { const actualSliderContainer = sliderContainer.querySelector('.slider-container'); initSlider(actualSliderContainer); }
    }
    
    window.shareProduct = async () => {
        if (!currentViewingAd) return showToast("No product selected.", "error");
        const shareData = {
            title: currentViewingAd.title, text: `Check out this item on Reoffy Pakistan: ${currentViewingAd.title}`,
            url: `${window.location.origin}${window.location.pathname}#product=${currentViewingAd.id}`
        };
        try { if (navigator.share) { await navigator.share(shareData); } else { await navigator.clipboard.writeText(shareData.url); showToast("Link copied to clipboard!", "success"); }
        } catch (err) { console.error("Share failed:", err); if (err.name !== 'AbortError') { showToast("Could not share product.", "error"); } }
    };
    
    function handleDeepLink() {
        const hash = window.location.hash;
        if (hash.startsWith('#product=')) {
            const adId = hash.substring(9);
            if (adId) {
                const checkDataLoaded = setInterval(() => {
                    if (allAdsData.length > 0) {
                        clearInterval(checkDataLoaded);
                        viewProductDetail(adId);
                    }
                }, 200);
            }
        }
    }

    function autoFillReferralCode() {
        const urlParams = new URLSearchParams(window.location.search);
        const refCode = urlParams.get('ref');
        if (refCode) {
            const referralInput = document.getElementById('signup-referral-code');
            if (referralInput) { referralInput.value = refCode; }
        }
    }
    
    // --- NEW: MONETIZATION & FOLLOW (UPDATED WITH TRUST SCORE & REAL EARNINGS) ---
    async function renderMonetizationScreen() {
        if (!currentUser) return;
        const container = document.getElementById('monetization-content-container');
        container.innerHTML = '<div class="screen-loader"><div class="loader"></div></div>';

        const userSnap = await get(ref(db, `users/${currentUser.uid}`));
        const profile = userSnap.val();

        const trustScore = profile.trustScore || 0;
        const isVerified = profile.isVerified || false;
        
        // Requirement: 10000 Trust Score (Default) OR value from admin
        const configRef = ref(db, 'config/monetizationThreshold');
        const configSnap = await get(configRef);
        const requiredTrustScore = configSnap.exists() ? configSnap.val() : 10000;
        
        const isComplete = trustScore >= requiredTrustScore;

        if(profile.isMonetized) {
            // --- REAL EARNING CALCULATION ---
            // 1. Get Admin Rates
            const ratesSnap = await get(ref(db, 'config/monetizationRates'));
            // Default rates if not set in admin panel
            const rates = ratesSnap.exists() ? ratesSnap.val() : { perView: 0.1, perLike: 0.5, perOrder: 50 }; 
            
            const ratePerView = rates.perView || 0;
            const ratePerLike = rates.perLike || 0;
            const ratePerOrder = rates.perOrder || 0;

            // 2. Calculate Total Views on User's Ads
            // We fetch all ads by this user to sum up visitors
            const adsSnap = await get(query(ref(db, 'ads'), orderByChild('uid'), equalTo(currentUser.uid)));
            let totalViews = 0;
            if (adsSnap.exists()) {
                adsSnap.forEach(c => {
                    const adData = c.val();
                    totalViews += (adData.visitors || 0);
                });
            }

            const totalLikes = profile.totalLikes || 0; 
            const completedOrders = profile.totalOrdersCompleted || 0;

            // 3. Final Calculation
            const totalEarnings = (totalViews * ratePerView) + (totalLikes * ratePerLike) + (completedOrders * ratePerOrder);
            
            container.innerHTML = `
            <div class="p-6 space-y-6">
                <div class="bg-gradient-to-br from-accent to-emerald-600 text-white p-6 rounded-2xl text-center shadow-lg">
                        <p class="text-sm opacity-80">Total Earnings</p>
                        <p class="text-5xl font-bold tracking-tight mt-1">Rs ${totalEarnings.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</p>
                        <div class="grid grid-cols-3 gap-2 mt-4 text-xs opacity-90 border-t border-white/20 pt-3">
                        <div>
                            <p class="font-bold">${totalViews}</p>
                            <p>Views</p>
                        </div>
                        <div>
                            <p class="font-bold">${totalLikes}</p>
                            <p>Likes</p>
                        </div>
                        <div>
                            <p class="font-bold">${completedOrders}</p>
                            <p>Orders</p>
                        </div>
                        </div>
                </div>
                <div class="bg-light-surface dark:bg-dark-surface p-4 rounded-lg">
                    <h3 class="font-bold mb-3">Withdrawal</h3>
                    <p class="text-sm text-gray-600 dark:text-gray-400 mb-4">Withdrawals are processed manually. Please contact support to withdraw your funds.</p>
                        <button onclick="openHelpCenter()" class="w-full bg-accent text-white font-bold py-3 rounded-lg">Contact Support to Withdraw</button>
                </div>
            </div>`;
        } else {
                // Application View
            let contentHTML = '';
            
            if (isComplete) {
                // Eligible
                contentHTML = `
                <div class="text-center py-8 px-4">
                    <div class="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                        <i class="bi bi-patch-check-fill text-4xl text-green-500"></i>
                    </div>
                    <h2 class="text-2xl font-bold mb-2">You are Eligible!</h2>
                    <p class="text-gray-600 dark:text-gray-400 mb-6">Congratulations! You have reached ${trustScore.toFixed(1)} Trust Score. You can now apply for monetization.</p>
                    <button onclick="applyForMonetization()" class="w-full bg-accent text-white font-bold py-4 rounded-xl text-lg shadow-lg shadow-accent/30 transition-transform active:scale-95">
                        Apply Now
                    </button>
                </div>`;
            } else {
                // Not Eligible
                const progress = Math.min((trustScore / requiredTrustScore) * 100, 100);
                contentHTML = `
                <div class="text-center py-8 px-4">
                    <div class="w-20 h-20 bg-gray-200 dark:bg-gray-700 rounded-full flex items-center justify-center mx-auto mb-4">
                        <i class="bi bi-shield-check text-4xl text-gray-500"></i>
                    </div>
                    <h2 class="text-xl font-bold mb-2">Build Your Trust</h2>
                    <p class="text-gray-600 dark:text-gray-400 mb-6 text-sm">You need a Trust Score of ${requiredTrustScore.toLocaleString()} to apply.</p>
                    
                    <div class="bg-light-surface dark:bg-dark-surface p-6 rounded-xl border dark:border-dark-border mb-6">
                        <div class="flex justify-between items-end mb-2">
                            <span class="font-bold text-lg">${trustScore.toFixed(1)}</span>
                            <span class="text-sm text-gray-500">/ ${requiredTrustScore.toLocaleString()} Points</span>
                        </div>
                        <div class="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2.5">
                            <div class="bg-accent h-2.5 rounded-full" style="width: ${progress}%"></div>
                        </div>
                    </div>
                    
                    <div class="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 p-4 rounded-lg text-sm">
                        <i class="bi bi-exclamation-circle-fill mr-2"></i> Get more 5-star reviews to increase your score!
                    </div>
                </div>`;
            }

            container.innerHTML = contentHTML;
        }
    }
    
    window.applyForMonetization = async () => {
            if (!currentUser) return;
            // Fetch admin link
            const configRef = ref(db, 'config/monetizationApplyLink');
            const snap = await get(configRef);
            const link = snap.exists() ? snap.val() : "https://wa.me/923000000000"; // Default fallback
            
            if(confirm("You will be redirected to the admin contact to complete your application.")) {
                window.open(link, '_blank');
            }
    };

    async function updateFollowButton(sellerUid) {
        if (!currentUser) {
            renderFollowButton(sellerUid, false);
            return;
        }
        const followingRef = ref(db, `users/${currentUser.uid}/following/${sellerUid}`);
        const snapshot = await get(followingRef);
        renderFollowButton(sellerUid, snapshot.exists());
    }

    function renderFollowButton(sellerUid, isFollowing) {
        const container = document.getElementById('follow-action-container');
        if (!container) return;
        
        if (currentUser && currentUser.uid === sellerUid) {
            container.innerHTML = ``;
        } else if (isFollowing) {
            container.innerHTML = `<button id="follow-action-button" onclick="viewPublicProfile('${sellerUid}')" class="bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-200"><i class="bi bi-chevron-right"></i></button>`;
        } else {
            container.innerHTML = `<button id="follow-action-button" onclick="toggleFollow(event, '${sellerUid}')" class="bg-blue-500 text-white"><i class="bi bi-plus-lg"></i></button>`;
        }
    }

    window.toggleFollow = async (event, sellerUid) => {
        event.stopPropagation();
        if (!currentUser) return navigateTo('auth-screen');

        const myFollowingRef = ref(db, `users/${currentUser.uid}/following/${sellerUid}`);
        const sellerFollowersRef = ref(db, `users/${sellerUid}/followers/${currentUser.uid}`);
        
        const isCurrentlyFollowing = (await get(myFollowingRef)).exists();

        try {
            const updates = {};
            updates[`users/${currentUser.uid}/following/${sellerUid}`] = isCurrentlyFollowing ? null : true;
            updates[`users/${sellerUid}/followers/${currentUser.uid}`] = isCurrentlyFollowing ? null : true;
            await update(ref(db), updates);
            
            showToast(isCurrentlyFollowing ? `You have unfollowed this seller.` : `You are now following this seller.`, 'success');
            renderFollowButton(sellerUid, !isCurrentlyFollowing);
        } catch (error) {
            console.error("Follow toggle failed:", error);
            showToast("An error occurred.", "error");
        }
    };
    
// --- INITIALIZATION ---
    function initializeFirstScreen() {
        const initialScreen = 'home-screen';
        
        historyStack.splice(0, historyStack.length, initialScreen);
        
        allScreens.forEach(s => {
            s.classList.toggle('active', s.id === initialScreen);
        });
        
        const navItems = document.querySelectorAll('#main-nav .nav-item');
        navItems.forEach(item => {
            const isTarget = item.dataset.target === initialScreen;
            item.classList.toggle('text-accent', isTarget);
            item.classList.toggle('text-gray-500', !isTarget);
            item.classList.toggle('dark:text-gray-400', !isTarget);
            item.querySelector('span').classList.toggle('font-medium', isTarget);
        });

        history.replaceState({ screen: initialScreen }, '', `#${initialScreen}`);
    }

    document.querySelectorAll('.nav-item').forEach(item => item.addEventListener('click', (e) => { e.preventDefault(); navigateTo(item.dataset.target); }));
    document.getElementById('buy-packages-banner-home').addEventListener('click', () => navigateTo('plans-screen'));
    
    showSkeletons(); 
    fetchAndPopulateConfig();
    fetchAndDisplayEventBanner();
    autoFillReferralCode();
    
    const initialHash = window.location.hash;
    if (initialHash && initialHash !== '#' && initialHash !== '#home-screen') {
            initializeFirstScreen();
            if (initialHash.startsWith('#product=')) {
            handleDeepLink();
            }
    } else {
        initializeFirstScreen();
    }
});