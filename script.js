import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js';

import { OrbitControls } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/controls/OrbitControls.js';

import JSZip from 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/+esm';

let scene;
let camera;
let renderer;
let controls;
let car = null;

let cameraMode = 'outside';

let outsidePosition;
let outsideTarget;
let interiorPosition;

let baseTheta = 0;
let basePhi = Math.PI / 2;

let yawOffset = 0;
let pitchOffset = 0;

let activePointer = null;
let previousX = 0;
let previousY = 0;

const loading = document.getElementById('loading');
const loadingText = document.getElementById('loading-text');
const progressBar = document.getElementById('progress-bar');
const progressValue = document.getElementById('progress-value');

const sceneElement = document.getElementById('scene');
const panel = document.getElementById('camera-panel');

const outsideButton = document.getElementById('outside-button');
const interiorButton = document.getElementById('interior-button');


/* YUKLANISH HOLATI */

function progress(value, message) {
    progressBar.style.width = value + '%';
    progressValue.textContent = value + '%';
    loadingText.textContent = message;
}


/* SALON KAMERASI */

function updateInteriorLook() {
    if (!camera || !interiorPosition) return;

    const phi = THREE.MathUtils.clamp(
        basePhi + pitchOffset,
        0.45,
        2.55
    );

    const theta = baseTheta + yawOffset;

    const direction = new THREE.Vector3().setFromSpherical(
        new THREE.Spherical(1, phi, theta)
    );

    const target = interiorPosition.clone().add(direction);

    // Kamera joyi o'zgarmaydi, faqat qarash yo'nalishi o'zgaradi
    camera.position.copy(interiorPosition);
    camera.lookAt(target);
}


/* KAMERA ALMASHTIRISH */

function switchCamera(mode) {
    if (!camera || !car) return;

    cameraMode = mode;

    if (mode === 'outside') {
        camera.fov = 55;
        camera.updateProjectionMatrix();

        controls.enabled = true;

        camera.position.copy(outsidePosition);
        controls.target.copy(outsideTarget);
        controls.update();
    }

    if (mode === 'interior') {
        camera.fov = 72;
        camera.updateProjectionMatrix();

        controls.enabled = false;

        yawOffset = 0;
        pitchOffset = 0;

        updateInteriorLook();
    }

    outsideButton.classList.toggle(
        'active',
        mode === 'outside'
    );

    interiorButton.classList.toggle(
        'active',
        mode === 'interior'
    );
}


/* TUGMALAR */

outsideButton.addEventListener('click', () => {
    switchCamera('outside');
});

interiorButton.addEventListener('click', () => {
    switchCamera('interior');
});


/* SALONDA BARMOQ BILAN QARASH */

function setupInteriorTouch() {
    const canvas = renderer.domElement;

    canvas.addEventListener('pointerdown', event => {
        if (cameraMode !== 'interior') return;

        activePointer = event.pointerId;

        previousX = event.clientX;
        previousY = event.clientY;

        try {
            canvas.setPointerCapture(event.pointerId);
        } catch (error) {}

        event.preventDefault();
    });

    canvas.addEventListener('pointermove', event => {
        if (
            cameraMode !== 'interior' ||
            activePointer !== event.pointerId
        ) {
            return;
        }

        const deltaX = event.clientX - previousX;
        const deltaY = event.clientY - previousY;

        previousX = event.clientX;
        previousY = event.clientY;

        yawOffset -= deltaX * 0.006;
        pitchOffset += deltaY * 0.004;

        yawOffset = THREE.MathUtils.clamp(
            yawOffset,
            -2.8,
            2.8
        );

        pitchOffset = THREE.MathUtils.clamp(
            pitchOffset,
            -0.65,
            0.65
        );

        updateInteriorLook();

        event.preventDefault();
    });

    function stopLook(event) {
        if (activePointer === event.pointerId) {
            activePointer = null;
        }
    }

    canvas.addEventListener('pointerup', stopLook);
    canvas.addEventListener('pointercancel', stopLook);
    canvas.addEventListener('lostpointercapture', stopLook);
}


/* ASOSIY O'YIN */

async function startGame() {
    try {
        progress(5, '3D dvigatel ishga tushmoqda...');

        scene = new THREE.Scene();
        scene.background = new THREE.Color(0x9db5c9);

        camera = new THREE.PerspectiveCamera(
            55,
            window.innerWidth / window.innerHeight,
            0.02,
            500
        );

        camera.position.set(7, 3.5, 8);

        renderer = new THREE.WebGLRenderer({
            antialias: true,
            powerPreference: 'high-performance'
        });

        renderer.setSize(
            window.innerWidth,
            window.innerHeight
        );

        renderer.setPixelRatio(
            Math.min(window.devicePixelRatio, 1.5)
        );

        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;

        renderer.shadowMap.enabled = true;

        renderer.domElement.style.touchAction = 'none';

        sceneElement.appendChild(renderer.domElement);


        /* YORITISH */

        scene.add(
            new THREE.HemisphereLight(
                0xffffff,
                0x777777,
                2.5
            )
        );

        const sunlight = new THREE.DirectionalLight(
            0xffffff,
            3
        );

        sunlight.position.set(30, 50, 25);
        sunlight.castShadow = true;
        sunlight.shadow.mapSize.set(2048, 2048);

        scene.add(sunlight);


        /* YER */

        const ground = new THREE.Mesh(
            new THREE.PlaneGeometry(100, 100),

            new THREE.MeshStandardMaterial({
                color: 0x42474c,
                roughness: 0.95
            })
        );

        ground.rotation.x = -Math.PI / 2;
        ground.position.y = -0.02;
        ground.receiveShadow = true;

        scene.add(ground);


        /* COBALT ZIP */

        progress(15, 'Cobalt modeli yuklanmoqda...');

        const response = await fetch(
            './assets/cars/cobalt/cobalt_model.zip'
        );

        if (!response.ok) {
            throw new Error('Cobalt ZIP topilmadi.');
        }

        const zipBuffer = await response.arrayBuffer();

        progress(35, 'Model arxivi ochilmoqda...');

        const zip = await JSZip.loadAsync(zipBuffer);

        const modelFile = Object.values(zip.files).find(file =>
            !file.dir &&
            file.name.toLowerCase().endsWith('.glb')
        );

        if (!modelFile) {
            throw new Error('GLB model topilmadi.');
        }

        const modelBuffer = await modelFile.async('arraybuffer');


        /* GLB MODEL */

        progress(55, 'Cobalt 3D modeli ochilmoqda...');

        const loader = new GLTFLoader();

        const gltf = await new Promise((resolve, reject) => {
            loader.parse(modelBuffer, '', resolve, reject);
        });

        car = gltf.scene;
        car.updateMatrixWorld(true);


        /* MODEL O'LCHAMI */

        const originalBox = new THREE.Box3().setFromObject(car);

        const originalSize = new THREE.Vector3();
        originalBox.getSize(originalSize);

        const originalCenter = new THREE.Vector3();
        originalBox.getCenter(originalCenter);

        const scale = 4.5 / Math.max(
            originalSize.x,
            originalSize.z
        );

        car.scale.setScalar(scale);

        car.position.set(
            -originalCenter.x * scale,
            -originalBox.min.y * scale,
            -originalCenter.z * scale
        );

        car.updateMatrixWorld(true);


        /* OYNA MATERIALLARI */

        const glassMaterial = new THREE.MeshPhysicalMaterial({
            color: 0xdceeff,
            roughness: 0.08,
            metalness: 0,
            transparent: true,
            opacity: 0.10,
            depthWrite: false,
            side: THREE.DoubleSide
        });

        car.traverse(object => {
            if (!object.isMesh) return;

            object.castShadow = true;
            object.receiveShadow = true;

            const name = object.name.toLowerCase();

            if (
                name.includes('windscreen') ||
                (name.includes('door') && name.includes('glass'))
            ) {
                object.material = glassMaterial;
                object.renderOrder = 2;
            }
        });

        scene.add(car);


        /* MODEL KOORDINATALARI */

        function modelPoint(x, y, z) {
            return new THREE.Vector3(
                (x - originalCenter.x) * scale,
                (y - originalBox.min.y) * scale,
                (z - originalCenter.z) * scale
            );
        }


        /* TASHQI KAMERA */

        outsidePosition = new THREE.Vector3(7, 3.5, 8);

        outsideTarget = new THREE.Vector3(
            0,
            originalSize.y * scale * 0.55,
            0
        );


        /* SALON KAMERASI */

        interiorPosition = modelPoint(
            -0.35,
            0.25,
            -0.55
        );

        const interiorTarget = modelPoint(
            -0.35,
            0.25,
            -2.50
        );

        const baseDirection = new THREE.Vector3()
            .subVectors(interiorTarget, interiorPosition)
            .normalize();

        const baseSpherical = new THREE.Spherical()
            .setFromVector3(baseDirection);

        baseTheta = baseSpherical.theta;
        basePhi = baseSpherical.phi;


        /* TASHQI KAMERA BOSHQARUVI */

        controls = new OrbitControls(
            camera,
            renderer.domElement
        );

        controls.enableDamping = true;
        controls.minDistance = 4;
        controls.maxDistance = 35;
        controls.maxPolarAngle = Math.PI / 2.05;

        controls.target.copy(outsideTarget);
        controls.update();


        /* SALON TOUCH BOSHQARUVI */

        setupInteriorTouch();


        /* EKRAN O'LCHAMI */

        window.addEventListener('resize', () => {
            camera.aspect =
                window.innerWidth / window.innerHeight;

            camera.updateProjectionMatrix();

            renderer.setSize(
                window.innerWidth,
                window.innerHeight
            );
        });


        /* ANIMATSIYA */

        function animate() {
            requestAnimationFrame(animate);

            if (
                cameraMode === 'outside' &&
                controls.enabled
            ) {
                controls.update();
            }

            renderer.render(scene, camera);
        }

        animate();


        /* O'YIN TAYYOR */

        progress(100, 'Cobalt tayyor!');

        setTimeout(() => {
            loading.hidden = true;
            panel.hidden = false;

            switchCamera('outside');

        }, 900);

        console.log('Cobalt Simulator tayyor.');

    } catch (error) {
        console.error('SIMULATOR ERROR:', error);

        loadingText.textContent =
            'XATOLIK: ' + error.message;

        progressValue.textContent = 'XATO';
    }
}

startGame();
