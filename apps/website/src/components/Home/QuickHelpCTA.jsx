import React from 'react';
import { FiHelpCircle, FiMail, FiArrowRight } from 'react-icons/fi';
import ScrollToTopLink from '../ScrollToTopLink';
import { Reveal } from '@nacos/animations';

const QuickHelpCTA = () => {
    return (
        <section className="py-16 lg:py-24 transition-colors duration-300 bg-[#f8f9fa] dark:bg-[#061e02] border-t border-gray-200/80 dark:border-[#138601]/25">
            <div className="max-w-5xl mx-auto padding-global">
                <Reveal y={20} className="relative overflow-hidden rounded-[var(--radius-card)] p-7 md:p-10 flex flex-col md:flex-row items-center justify-between gap-6 border bg-white dark:bg-[#083002] border-gray-200 dark:border-[#138601]/30 border-l-[3px] border-l-[#138601] shadow-[var(--shadow-xs)]">
                    
                    {/* Content */}
                    <div className="relative flex items-start gap-4 flex-1">
                        <div className="hidden sm:flex w-12 h-12 rounded-[var(--radius-control)] bg-[#138601] items-center justify-center text-white text-xl flex-shrink-0 shadow-[var(--shadow-xs)]">
                            <FiHelpCircle />
                        </div>
                        <div>
                            <h3 className="text-xl md:text-2xl font-bold mb-1.5 text-black dark:text-white tracking-tight">
                                Have Questions or Need Help?
                            </h3>
                            <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed max-w-lg">
                                Whether you have questions about admissions, courses, curriculum, or student clearance — the department is here to support you.
                            </p>
                        </div>
                    </div>

                    {/* CTA Buttons */}
                    <div className="relative flex flex-col sm:flex-row gap-3 flex-shrink-0 w-full sm:w-auto">
                        <ScrollToTopLink
                            to="/contact"
                            className="btn-primary inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-[#138601] hover:bg-[#0f6c01] text-white font-medium tracking-[-0.005em] text-sm rounded-[var(--radius-button)] shadow-[var(--shadow-xs)] hover:shadow-[var(--shadow-sm)] transition-all duration-300 active:scale-[0.99] cursor-pointer min-h-[44px]"
                        >
                            <FiMail className="text-sm" />
                            <span>Contact Us</span>
                            <FiArrowRight className="text-xs" />
                        </ScrollToTopLink>
                        <ScrollToTopLink
                            to="/faqs"
                            className="btn-secondary inline-flex items-center justify-center gap-2 px-6 py-2.5 font-medium tracking-[-0.005em] text-sm text-gray-900 dark:text-white bg-[#f1f3f5] dark:bg-[#041801] hover:bg-[#e9ecef] dark:hover:bg-[#138601] rounded-[var(--radius-button)] border border-gray-200 dark:border-[#138601]/30 shadow-[var(--shadow-xs)] transition-all duration-300 active:scale-[0.99] cursor-pointer min-h-[44px]"
                        >
                            <FiHelpCircle className="text-sm" />
                            <span>View FAQs</span>
                        </ScrollToTopLink>
                    </div>
                </Reveal>
            </div>
        </section>
    );
};

export default QuickHelpCTA;
