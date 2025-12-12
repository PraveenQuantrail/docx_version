import React from 'react'
import { useEffect, useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist/webpack";

import { GrFormPrevious } from "react-icons/gr";
import { GrFormNext } from "react-icons/gr";
import { CgZoomIn } from "react-icons/cg";
import { CgZoomOut } from "react-icons/cg";
import { MdCloseFullscreen } from "react-icons/md";

function PdfView({ pdfDataUri }) {
    const canvasRef = useRef(null);
    const [pdfDoc, setPdfDoc] = useState(null);
    const [pageNum, setPageNum] = useState(1);
    const [scale, setScale] = useState(0.8);

    // Load PDF
    useEffect(() => {
        const loadingTask = pdfjsLib.getDocument(pdfDataUri);
        loadingTask.promise.then((pdf) => {
            setPdfDoc(pdf);
            setPageNum(1);
        });
    }, [pdfDataUri]);

    // Render Page
    useEffect(() => {
        if (!pdfDoc) return;

        const renderPage = async () => {
            const page = await pdfDoc.getPage(pageNum);
            const viewport = page.getViewport({ scale });

            const canvas = canvasRef.current;
            const ctx = canvas.getContext("2d");

            canvas.height = viewport.height;
            canvas.width = viewport.width;

            await page.render({ canvasContext: ctx, viewport }).promise;
        };

        renderPage();
    }, [pdfDoc, pageNum, scale]);

    const nextPage = () => {
        if (pageNum < pdfDoc.numPages) setPageNum(pageNum + 1);
    };

    const prevPage = () => {
        if (pageNum > 1) setPageNum(pageNum - 1);
    };

    const zoomIn = () => setScale((scale) => (scale === 1.8) ? scale : scale + 0.2);
    const zoomOut = () => setScale(scale > 0.4 ? scale - 0.2 : scale);
    const fitWidth = () => setScale(1.0);

    return (
        <div className='w-full align-middle'>
            <div
                id='toolbar'
                className='p-3 flex justify-center gap-6 bg-gray-50 border items-center'
            >
                <div className='flex items-center justify-center gap-1'>
                    <button title='prev' onClick={prevPage} disabled={pageNum === 1} className='hover:bg-gray-200 w-6 h-6 flex items-center justify-center rounded-lg'>
                        <GrFormPrevious />
                    </button>

                    <span>
                        {pageNum} / {pdfDoc?.numPages || 0}
                    </span>

                    <button title='next' onClick={nextPage} disabled={!pdfDoc || pageNum === pdfDoc.numPages} className='hover:bg-gray-200 w-6 h-6 flex items-center justify-center rounded-lg'>
                        <GrFormNext />
                    </button>
                </div>

                <button onClick={zoomOut} title='Zoom-out' className='hover:bg-gray-200 w-6 h-6 flex items-center justify-center rounded-lg'><CgZoomOut /></button>
                <button onClick={zoomIn} title='Zoom-in' className='hover:bg-gray-200 w-6 h-6 flex items-center justify-center rounded-lg'><CgZoomIn /></button>
                <button onClick={fitWidth} className='hover:bg-gray-200 w-6 h-6 flex items-center justify-center rounded-lg'><MdCloseFullscreen /></button>
            </div>

            {/* PDF Canvas */}
            <div 
            className='mb-3 overflow-auto h-[80vh] flex justify-center items-start'
            >
                <canvas
                    ref={canvasRef}
                    style={{
                        marginTop: 20,
                        borderRadius: 4,
                        background: "white",
                    }}
                />
            </div>
        </div>
    );
}

export default PdfView




